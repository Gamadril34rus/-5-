package ru.budi5ka.app;
import android.content.*;
import android.media.Ringtone;
import android.media.RingtoneManager;
import android.os.Vibrator;
import android.os.VibrationEffect;
import android.os.Build;
import android.widget.Toast;
public class AlarmReceiver extends BroadcastReceiver {
 public void onReceive(Context c, Intent i) {
  try { Ringtone r=RingtoneManager.getRingtone(c,RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM)); if(r!=null) r.play(); } catch(Exception e) {}
  try { Vibrator v=(Vibrator)c.getSystemService(Context.VIBRATOR_SERVICE); if(v!=null) { if(Build.VERSION.SDK_INT>=26)v.vibrate(VibrationEffect.createWaveform(new long[]{0,700,400,700},0)); else v.vibrate(new long[]{0,700,400,700},0); } } catch(Exception e) {}
  Toast.makeText(c,"Буди5ка! Пора вставать.",Toast.LENGTH_LONG).show();
 }
}
