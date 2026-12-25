package ru.shiftdva.app;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Build;

public class AlarmReceiver extends BroadcastReceiver {
 @Override public void onReceive(Context context, Intent intent) {
   String label=intent.getStringExtra("label"); if(label==null)label="Пора на смену";
   Intent service=new Intent(context,RingService.class).putExtra("label",label).putExtra("key",intent.getStringExtra("key"));
   try { if(Build.VERSION.SDK_INT>=26)context.startForegroundService(service); else context.startService(service); } catch(Exception ignored){}
   AlarmScheduler.scheduleAll(context);
 }
}
