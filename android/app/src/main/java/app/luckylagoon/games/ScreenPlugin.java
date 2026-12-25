package app.luckylagoon.games;

import android.content.pm.ActivityInfo;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Lets the picture turn with the phone, or keeps it upright. */
@CapacitorPlugin(name = "Screen")
public class ScreenPlugin extends Plugin {

    @PluginMethod
    public void turn(PluginCall call) {
        boolean free = Boolean.TRUE.equals(call.getBoolean("free", true));
        getActivity().runOnUiThread(() -> {
            getActivity().setRequestedOrientation(free ? ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED : ActivityInfo.SCREEN_ORIENTATION_PORTRAIT);
            call.resolve();
        });
    }
}
