package ru.budi5ka.app;
import android.content.*;
import android.app.*;
public class BootReceiver extends BroadcastReceiver {
 public void onReceive(Context c, Intent i) {
  long t=c.getSharedPreferences("budi5ka",0).getLong("next",0);
  if(t>System.currentTimeMillis()) {
   Intent a=new Intent(c,AlarmReceiver.class);
   PendingIntent p=PendingIntent.getBroadcast(c,1,a,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
   c.getSystemService(AlarmManager.class).setAlarmClock(new AlarmManager.AlarmClockInfo(t,p),p);
  }
 }
}
