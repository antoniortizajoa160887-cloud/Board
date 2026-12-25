package app.luckylagoon.games;

import android.app.DownloadManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.job.JobInfo;
import android.app.job.JobScheduler;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.FileProvider;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Everything about newer versions: finding one, saying so, downloading it and starting the installer. */
final class Updates {

    /** Only files from the game's own releases are ever downloaded. */
    static final String FILES = "https://github.com/antoniortizajoa160887-cloud/Board/releases/download/";
    /** Set on the intent when the app was opened from the "new version" notification. */
    static final String ASKED = "app.luckylagoon.games.UPDATE";

    private static final String RELEASE = "https://api.github.com/repos/antoniortizajoa160887-cloud/Board/releases/tags/apk-latest";
    private static final Pattern BUILD = Pattern.compile("build:\\s*([0-9a-f]+)");
    private static final String APK = "lucky-lagoon.apk";
    private static final String CHANNEL = "updates";
    private static final int JOB = 4071, NOTE = 71;
    private static final long HALF_DAY = 12 * 60 * 60 * 1000L;

    private Updates() {}

    static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences("updates", Context.MODE_PRIVATE);
    }

    /** Twice a day, whenever there is a connection, also after the phone was switched off. */
    static void schedule(Context c) {
        JobScheduler jobs = (JobScheduler) c.getSystemService(Context.JOB_SCHEDULER_SERVICE);
        if (jobs == null || jobs.getPendingJob(JOB) != null) return;
        jobs.schedule(
            new JobInfo.Builder(JOB, new ComponentName(c, UpdateJob.class))
                .setPeriodic(HALF_DAY)
                .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
                .setPersisted(true)
                .build()
        );
    }

    /** The build this app was made from. */
    static String here(Context c) {
        try (InputStream in = c.getAssets().open("public/version.json")) {
            return new JSONObject(text(in)).optString("build");
        } catch (IOException | JSONException e) {
            return "";
        }
    }

    /** Asks for the newest release and shows one notification for each new build. */
    static void look(Context c) throws IOException, JSONException {
        HttpURLConnection con = (HttpURLConnection) new URL(RELEASE).openConnection();
        con.setConnectTimeout(15000);
        con.setReadTimeout(15000);
        con.setRequestProperty("Accept", "application/vnd.github+json");
        JSONObject release;
        try {
            if (con.getResponseCode() != 200) return;
            try (InputStream in = con.getInputStream()) { release = new JSONObject(text(in)); }
        } finally {
            con.disconnect();
        }
        Matcher m = BUILD.matcher(release.optString("body"));
        if (!m.find() || !hasApk(release.optJSONArray("assets"))) return;
        String id = m.group(1), mine = here(c);
        if (mine.isEmpty() || mine.equals(id) || id.equals(prefs(c).getString("told", null))) return;
        if (tell(c)) prefs(c).edit().putString("told", id).apply();
    }

    private static boolean hasApk(JSONArray files) {
        for (int i = 0; files != null && i < files.length(); i++) {
            JSONObject f = files.optJSONObject(i);
            if (f != null && f.optString("name").endsWith(".apk")) return true;
        }
        return false;
    }

    private static boolean tell(Context c) {
        NotificationManagerCompat notes = NotificationManagerCompat.from(c);
        if (!notes.areNotificationsEnabled()) return false;
        boolean es = "es".equals(prefs(c).getString("lang", "en"));
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel channel = new NotificationChannel(CHANNEL, es ? "Versiones nuevas" : "New versions", NotificationManager.IMPORTANCE_DEFAULT);
            NotificationManager manager = c.getSystemService(NotificationManager.class);
            if (manager != null) manager.createNotificationChannel(channel);
        }
        Intent open = new Intent(c, MainActivity.class).putExtra(ASKED, true).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent tap = PendingIntent.getActivity(c, 0, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        String text = es ? "Toca para descargarla. Conservas tus fichas y tu progreso." : "Tap to download it. Your chips and progress stay.";
        try {
            notes.notify(NOTE, new NotificationCompat.Builder(c, CHANNEL)
                .setSmallIcon(R.drawable.ic_otter)
                .setColor(0xFFE2A93B)
                .setContentTitle(es ? "Nueva versión de Lucky Lagoon" : "A new Lucky Lagoon is ready")
                .setContentText(text)
                .setStyle(new NotificationCompat.BigTextStyle().bigText(text))
                .setContentIntent(tap)
                .setAutoCancel(true)
                .build());
            return true;
        } catch (SecurityException e) {
            return false;
        }
    }

    static void untell(Context c) {
        NotificationManagerCompat.from(c).cancel(NOTE);
    }

    // ---- the file ----

    private static DownloadManager manager(Context c) {
        return (DownloadManager) c.getSystemService(Context.DOWNLOAD_SERVICE);
    }

    private static File file(Context c) {
        return new File(c.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS), APK);
    }

    static long download(Context c) {
        return prefs(c).getLong("download", -1);
    }

    /** Android's own download manager fetches the file, shows its progress and goes on when the game is closed. */
    static void fetch(Context c, String url, String title, String build) {
        clear(c);
        long id = manager(c).enqueue(
            new DownloadManager.Request(Uri.parse(url))
                .setTitle(title)
                .setMimeType("application/vnd.android.package-archive")
                .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
                .setDestinationInExternalFilesDir(c, Environment.DIRECTORY_DOWNLOADS, APK)
        );
        prefs(c).edit().putLong("download", id).putString("build", build).apply();
    }

    /** Forgets the last download and deletes its file. */
    static void clear(Context c) {
        long id = download(c);
        if (id >= 0) manager(c).remove(id);
        File old = file(c);
        if (old.exists()) old.delete();
        prefs(c).edit().remove("download").remove("build").apply();
    }

    /** "none", "loading", "ready" or "failed", with the part that has arrived (0 to 1). */
    static Object[] state(Context c) {
        long id = download(c);
        if (id < 0) return new Object[] { "none", 0.0 };
        try (Cursor q = manager(c).query(new DownloadManager.Query().setFilterById(id))) {
            if (q == null || !q.moveToFirst()) return new Object[] { "none", 0.0 };
            int status = q.getInt(q.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS));
            if (status == DownloadManager.STATUS_SUCCESSFUL) return new Object[] { file(c).exists() ? "ready" : "none", 1.0 };
            if (status == DownloadManager.STATUS_FAILED) return new Object[] { "failed", 0.0 };
            double have = q.getLong(q.getColumnIndexOrThrow(DownloadManager.COLUMN_BYTES_DOWNLOADED_SO_FAR));
            double all = q.getLong(q.getColumnIndexOrThrow(DownloadManager.COLUMN_TOTAL_SIZE_BYTES));
            return new Object[] { "loading", all > 0 ? have / all : 0.0 };
        }
    }

    /** Hands the file to Android's installer, which asks the player and keeps all of the game's data. */
    static boolean install(Context c) {
        File apk = file(c);
        if (!apk.exists()) return false;
        Uri uri = FileProvider.getUriForFile(c, c.getPackageName() + ".fileprovider", apk);
        Intent go = new Intent(Intent.ACTION_VIEW)
            .setDataAndType(uri, "application/vnd.android.package-archive")
            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
        try {
            c.startActivity(go);
            return true;
        } catch (RuntimeException e) {
            return false;
        }
    }

    private static String text(InputStream in) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] part = new byte[8192];
        for (int n; (n = in.read(part)) > 0; ) out.write(part, 0, n);
        return new String(out.toByteArray(), StandardCharsets.UTF_8);
    }
}
