package app.efscore.analyze;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.graphics.Bitmap;
import android.graphics.PixelFormat;
import android.hardware.display.DisplayManager;
import android.hardware.display.VirtualDisplay;
import android.media.Image;
import android.media.ImageReader;
import android.media.projection.MediaProjection;
import android.media.projection.MediaProjectionManager;
import android.os.Build;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.IBinder;
import android.util.DisplayMetrics;

import androidx.core.app.NotificationCompat;

import java.io.File;
import java.io.FileOutputStream;
import java.nio.ByteBuffer;
import java.util.Arrays;

/**
 * Foreground service that watches the screen while eFootball is played. Once a second
 * it takes a small greyscale signature of the screen. Gameplay changes every sample;
 * when the picture moves and then holds still for two samples, a menu or stats page has
 * opened, so one JPEG is kept. Nothing leaves the phone from here.
 */
public class CaptureService extends Service {
    static final String ACTION_START = "app.efscore.CAPTURE_START";
    static final String ACTION_STOP = "app.efscore.CAPTURE_STOP";
    static final String EXTRA_CODE = "code";
    static final String EXTRA_DATA = "data";
    static volatile boolean running = false;
    static volatile int blackFrames = 0;

    private static final String CHANNEL = "capture";
    private static final int NOTE_ID = 7;
    private static final int MAX_FILES = 24;
    private static final long SAMPLE_MS = 1000;
    private static final int SIG_W = 32, SIG_H = 18;
    private static final double MOTION = 9.0;   // mean abs diff (0-255) that counts as motion
    private static final double STILL = 2.5;    // below this the screen is holding still
    private static final double NEW_PAGE = 6.0; // a kept frame must differ this much from the last kept one

    private MediaProjection projection;
    private VirtualDisplay display;
    private ImageReader reader;
    private HandlerThread thread;
    private Handler handler;
    private int[] prevSig, keptSig;
    private boolean moved = false;
    private int stillCount = 0;

    static File dir(Context c) {
        File d = new File(c.getFilesDir(), "captures");
        if (!d.exists()) d.mkdirs();
        return d;
    }

    @Override public IBinder onBind(Intent intent) { return null; }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent == null || ACTION_STOP.equals(intent.getAction())) { stopAll(); return START_NOT_STICKY; }
        if (running) return START_NOT_STICKY;

        // Android 14+: the service must be in the foreground before the projection is created.
        if (Build.VERSION.SDK_INT >= 29) startForeground(NOTE_ID, note(), ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION);
        else startForeground(NOTE_ID, note());

        int code = intent.getIntExtra(EXTRA_CODE, 0);
        Intent data = Build.VERSION.SDK_INT >= 33 ? intent.getParcelableExtra(EXTRA_DATA, Intent.class) : intent.getParcelableExtra(EXTRA_DATA);
        MediaProjectionManager mpm = (MediaProjectionManager) getSystemService(MEDIA_PROJECTION_SERVICE);
        projection = data == null ? null : mpm.getMediaProjection(code, data);
        if (projection == null) { stopAll(); return START_NOT_STICKY; }

        thread = new HandlerThread("efscore-capture");
        thread.start();
        handler = new Handler(thread.getLooper());
        projection.registerCallback(new MediaProjection.Callback() {
            @Override public void onStop() { stopAll(); }
        }, handler);

        DisplayMetrics m = getResources().getDisplayMetrics();
        int w = m.widthPixels, h = m.heightPixels;
        float scale = Math.min(1f, 1280f / Math.max(w, h)); // long side 1280 px is plenty to read stats
        w = Math.max(2, Math.round(w * scale) & ~1);
        h = Math.max(2, Math.round(h * scale) & ~1);
        reader = ImageReader.newInstance(w, h, PixelFormat.RGBA_8888, 2);
        display = projection.createVirtualDisplay("efscore", w, h, m.densityDpi,
            DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR, reader.getSurface(), null, handler);

        running = true;
        blackFrames = 0;
        handler.postDelayed(tick, SAMPLE_MS);
        return START_NOT_STICKY;
    }

    private final Runnable tick = new Runnable() {
        @Override public void run() {
            if (!running) return;
            try { sample(); } catch (Exception ignored) { }
            if (running) handler.postDelayed(this, SAMPLE_MS);
        }
    };

    private void sample() {
        Image img = reader.acquireLatestImage();
        if (img == null) return;
        Bitmap bmp;
        try { bmp = toBitmap(img); } finally { img.close(); }

        int[] sig = signature(bmp);
        int mean = 0;
        for (int v : sig) mean += v;
        mean /= sig.length;
        if (mean < 4) { blackFrames++; bmp.recycle(); return; } // protected (FLAG_SECURE) or blank screen

        if (prevSig != null) {
            double d = diff(sig, prevSig);
            if (d > MOTION) { moved = true; stillCount = 0; }
            else if (d < STILL && moved) {
                stillCount++;
                if (stillCount >= 2) {
                    moved = false;
                    stillCount = 0;
                    if (keptSig == null || diff(sig, keptSig) > NEW_PAGE) { save(bmp); keptSig = sig; }
                }
            }
        }
        prevSig = sig;
        bmp.recycle();
    }

    private static Bitmap toBitmap(Image img) {
        Image.Plane p = img.getPlanes()[0];
        ByteBuffer buf = p.getBuffer();
        int pixelStride = p.getPixelStride(), rowStride = p.getRowStride();
        int w = img.getWidth(), h = img.getHeight();
        int padW = w + (rowStride - pixelStride * w) / pixelStride;
        Bitmap full = Bitmap.createBitmap(padW, h, Bitmap.Config.ARGB_8888);
        full.copyPixelsFromBuffer(buf);
        if (padW == w) return full;
        Bitmap crop = Bitmap.createBitmap(full, 0, 0, w, h);
        full.recycle();
        return crop;
    }

    private static int[] signature(Bitmap b) {
        Bitmap s = Bitmap.createScaledBitmap(b, SIG_W, SIG_H, true);
        int[] px = new int[SIG_W * SIG_H];
        s.getPixels(px, 0, SIG_W, 0, 0, SIG_W, SIG_H);
        s.recycle();
        for (int i = 0; i < px.length; i++) {
            int c = px[i];
            px[i] = (((c >> 16) & 255) * 30 + ((c >> 8) & 255) * 59 + (c & 255) * 11) / 100;
        }
        return px;
    }

    private static double diff(int[] a, int[] b) {
        long t = 0;
        for (int i = 0; i < a.length; i++) t += Math.abs(a[i] - b[i]);
        return (double) t / a.length;
    }

    private void save(Bitmap b) {
        File d = dir(this);
        File f = new File(d, "cap_" + System.currentTimeMillis() + ".jpg");
        try (FileOutputStream out = new FileOutputStream(f)) {
            b.compress(Bitmap.CompressFormat.JPEG, 82, out);
        } catch (Exception e) { f.delete(); return; }
        File[] fs = d.listFiles((x, n) -> n.endsWith(".jpg"));
        if (fs != null && fs.length > MAX_FILES) {
            Arrays.sort(fs, (x, y) -> Long.compare(x.lastModified(), y.lastModified()));
            for (int i = 0; i < fs.length - MAX_FILES; i++) fs[i].delete();
        }
    }

    private Notification note() {
        NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        if (Build.VERSION.SDK_INT >= 26 && nm.getNotificationChannel(CHANNEL) == null) {
            nm.createNotificationChannel(new NotificationChannel(CHANNEL, "Match capture", NotificationManager.IMPORTANCE_LOW));
        }
        int piFlags = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
        PendingIntent stop = PendingIntent.getService(this, 1, new Intent(this, CaptureService.class).setAction(ACTION_STOP), piFlags);
        PendingIntent open = PendingIntent.getActivity(this, 2, new Intent(this, MainActivity.class), piFlags);
        return new NotificationCompat.Builder(this, CHANNEL)
            .setSmallIcon(android.R.drawable.ic_menu_camera)
            .setContentTitle("eFScore is watching for stats screens")
            .setContentText("Play your match. Open the stats pages at full time.")
            .setContentIntent(open)
            .setOngoing(true)
            .addAction(0, "Stop", stop)
            .build();
    }

    private void stopAll() {
        running = false;
        if (handler != null) handler.removeCallbacksAndMessages(null);
        if (display != null) { display.release(); display = null; }
        if (reader != null) { reader.close(); reader = null; }
        if (projection != null) { MediaProjection p = projection; projection = null; p.stop(); }
        if (thread != null) { thread.quitSafely(); thread = null; }
        stopForeground(STOP_FOREGROUND_REMOVE);
        stopSelf();
    }

    @Override public void onDestroy() { stopAll(); super.onDestroy(); }
}
