package app.efscore.analyze;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.media.projection.MediaProjectionManager;
import android.os.Build;
import android.util.Base64;

import androidx.activity.result.ActivityResult;
import androidx.core.content.ContextCompat;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.util.Arrays;

/**
 * Auto-capture for eFootball on Android. Asks for screen-capture consent, then runs
 * CaptureService, which keeps a JPEG each time the screen settles after motion
 * (a stats, ratings or squad page). Frames stay in app storage until the web app
 * reads them with getPending() and deletes them with clear().
 */
@CapacitorPlugin(
    name = "ScreenCapture",
    permissions = { @Permission(alias = "notifications", strings = { "android.permission.POST_NOTIFICATIONS" }) }
)
public class ScreenCapturePlugin extends Plugin {

    @PluginMethod
    public void start(PluginCall call) {
        if (CaptureService.running) { call.resolve(status()); return; }
        if (Build.VERSION.SDK_INT >= 33 && getPermissionState("notifications") != com.getcapacitor.PermissionState.GRANTED) {
            requestPermissionForAlias("notifications", call, "afterNotifications");
            return;
        }
        askProjection(call);
    }

    @PermissionCallback
    private void afterNotifications(PluginCall call) {
        // The capture works without the notification permission; the Stop button just won't show.
        askProjection(call);
    }

    private void askProjection(PluginCall call) {
        MediaProjectionManager mpm = (MediaProjectionManager) getContext().getSystemService(Context.MEDIA_PROJECTION_SERVICE);
        startActivityForResult(call, mpm.createScreenCaptureIntent(), "onProjection");
    }

    @ActivityCallback
    private void onProjection(PluginCall call, ActivityResult result) {
        if (call == null) return;
        if (result.getResultCode() != Activity.RESULT_OK || result.getData() == null) {
            call.reject("Screen capture was not allowed.", "DENIED");
            return;
        }
        Intent svc = new Intent(getContext(), CaptureService.class)
            .setAction(CaptureService.ACTION_START)
            .putExtra(CaptureService.EXTRA_CODE, result.getResultCode())
            .putExtra(CaptureService.EXTRA_DATA, result.getData());
        ContextCompat.startForegroundService(getContext(), svc);
        JSObject s = status();
        s.put("running", true);
        call.resolve(s);
    }

    @PluginMethod
    public void stop(PluginCall call) {
        getContext().startService(new Intent(getContext(), CaptureService.class).setAction(CaptureService.ACTION_STOP));
        call.resolve(status());
    }

    @PluginMethod
    public void status(PluginCall call) { call.resolve(status()); }

    private JSObject status() {
        JSObject o = new JSObject();
        o.put("running", CaptureService.running);
        o.put("pending", files().length);
        o.put("blackFrames", CaptureService.blackFrames);
        return o;
    }

    /** Oldest first, at most `limit` frames, each as base64 JPEG. */
    @PluginMethod
    public void getPending(PluginCall call) {
        int limit = call.getInt("limit", 8);
        JSArray out = new JSArray();
        File[] fs = files();
        for (int i = 0; i < fs.length && i < limit; i++) {
            try {
                JSObject f = new JSObject();
                f.put("name", fs[i].getName());
                f.put("time", fs[i].lastModified());
                f.put("data", Base64.encodeToString(read(fs[i]), Base64.NO_WRAP));
                out.put(f);
            } catch (IOException ignored) { }
        }
        JSObject r = new JSObject();
        r.put("frames", out);
        call.resolve(r);
    }

    /** Deletes the named frames, or all of them when no names are given. */
    @PluginMethod
    public void clear(PluginCall call) {
        JSArray names = call.getArray("names");
        for (File f : files()) {
            boolean match = names == null;
            if (names != null) {
                for (int i = 0; i < names.length(); i++) if (f.getName().equals(names.optString(i))) { match = true; break; }
            }
            if (match) f.delete();
        }
        call.resolve(status());
    }

    private File[] files() {
        File[] fs = CaptureService.dir(getContext()).listFiles((d, n) -> n.endsWith(".jpg"));
        if (fs == null) return new File[0];
        Arrays.sort(fs, (a, b) -> Long.compare(a.lastModified(), b.lastModified()));
        return fs;
    }

    private static byte[] read(File f) throws IOException {
        byte[] b = new byte[(int) f.length()];
        try (FileInputStream in = new FileInputStream(f)) {
            int off = 0;
            while (off < b.length) { int n = in.read(b, off, b.length - off); if (n < 0) break; off += n; }
        }
        return b;
    }
}
