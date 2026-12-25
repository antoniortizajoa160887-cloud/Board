package app.luckylagoon.games;

import android.app.job.JobParameters;
import android.app.job.JobService;
import android.util.Log;

/** Looks for a newer version now and then, also while the game is closed. */
public class UpdateJob extends JobService {

    private Thread work;

    @Override
    public boolean onStartJob(JobParameters params) {
        work = new Thread(() -> {
            try {
                Updates.look(getApplicationContext());
            } catch (Exception e) {
                Log.i("LuckyLagoon", "No answer about new versions, next time");
            }
            jobFinished(params, false);
        });
        work.start();
        return true;
    }

    @Override
    public boolean onStopJob(JobParameters params) {
        if (work != null) work.interrupt();
        return false;
    }
}
