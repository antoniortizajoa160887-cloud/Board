package app.luckylagoon.games;

import android.Manifest;
import android.app.DownloadManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

/** The game's side of {@link Updates}: starts a download, tells how far it is, opens the installer. */
@CapacitorPlugin(name = "Updater", permissions = { @Permission(alias = "notes", strings = { Manifest.permission.POST_NOTIFICATIONS }) })
public class UpdaterPlugin extends Plugin {

    private BroadcastReceiver done;

    @Override
    public void load() {
        done = new BroadcastReceiver() {
            @Override
            public void onReceive(Context context, Intent intent) {
                if (intent.getLongExtra(DownloadManager.EXTRA_DOWNLOAD_ID, -2) != Updates.download(context)) return;
                if ("ready".equals(Updates.state(context)[0])) Updates.install(getActivity());
            }
        };
        // The download manager is another app, so its message has to be let in.
        ContextCompat.registerReceiver(getContext(), done, new IntentFilter(DownloadManager.ACTION_DOWNLOAD_COMPLETE), ContextCompat.RECEIVER_EXPORTED);
    }

    @Override
    protected void handleOnDestroy() {
        if (done != null) getContext().unregisterReceiver(done);
        done = null;
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        super.handleOnNewIntent(intent);
        if (intent == null || !intent.getBooleanExtra(Updates.ASKED, false)) return;
        intent.removeExtra(Updates.ASKED);
        // Kept until the game listens: this also runs while the game is still starting.
        notifyListeners("asked", new JSObject(), true);
    }

    /** Called when the game has started and when its language changes, which the notification uses too. */
    @PluginMethod
    public void start(PluginCall call) {
        Context c = getContext();
        Updates.prefs(c).edit().putString("lang", call.getString("lang", "en")).apply();
        Updates.schedule(c);
        Updates.untell(c);
        // The downloaded file is this very version by now: it can go.
        if (Updates.here(c).equals(Updates.prefs(c).getString("build", null))) Updates.clear(c);
        call.resolve();
    }

    @PluginMethod
    public void download(PluginCall call) {
        String url = call.getString("url"), build = call.getString("build", "");
        if (url == null || !url.startsWith(Updates.FILES)) {
            call.reject("Not a file of this game");
            return;
        }
        try {
            Updates.fetch(getContext(), url, call.getString("title", "Lucky Lagoon"), build);
            call.resolve();
        } catch (RuntimeException e) {
            call.reject("The download did not start", e);
        }
    }

    @PluginMethod
    public void state(PluginCall call) {
        Object[] s = Updates.state(getContext());
        call.resolve(new JSObject().put("stage", (String) s[0]).put("part", (double) s[1]).put("build", Updates.prefs(getContext()).getString("build", "")));
    }

    @PluginMethod
    public void install(PluginCall call) {
        if (Updates.install(getActivity())) call.resolve();
        else call.reject("The file is not there");
    }

    /** Whether notifications may be shown. */
    @PluginMethod
    public void notes(PluginCall call) {
        call.resolve(new JSObject().put("on", allowed()));
    }

    @PluginMethod
    public void askNotes(PluginCall call) {
        if (allowed() || Build.VERSION.SDK_INT < 33) notes(call);
        else requestPermissionForAlias("notes", call, "notesAnswered");
    }

    /** Android asks only twice: after that the player has to turn notifications on in the phone's settings. */
    @PluginMethod
    public void noteSettings(PluginCall call) {
        Intent go = Build.VERSION.SDK_INT >= 26
            ? new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, getContext().getPackageName())
            : new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", getContext().getPackageName(), null));
        try {
            getActivity().startActivity(go);
            call.resolve();
        } catch (RuntimeException e) {
            call.reject("No settings page", e);
        }
    }

    @PermissionCallback
    private void notesAnswered(PluginCall call) {
        notes(call);
    }

    private boolean allowed() {
        return NotificationManagerCompat.from(getContext()).areNotificationsEnabled();
    }
}
