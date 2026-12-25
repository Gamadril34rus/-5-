package ru.shiftdva.app;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

public class AlarmActionReceiver extends BroadcastReceiver {
 @Override public void onReceive(Context c, Intent i) {
   String action=i.getAction(); String label=i.getStringExtra("label");
   ShiftPrefs.dismiss(c,i.getStringExtra("key"));
   c.stopService(new Intent(c,RingService.class));
   if("SNOOZE".equals(action)) AlarmScheduler.scheduleSnooze(c,label==null?"Будильник":label);
 }
}
