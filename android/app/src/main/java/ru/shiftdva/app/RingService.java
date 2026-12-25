package ru.shiftdva.app;

import android.app.*;
import android.content.*;
import android.media.Ringtone;
import android.media.RingtoneManager;
import android.media.AudioAttributes;
import android.net.Uri;
import android.os.*;
import android.graphics.Color;
import android.content.pm.ServiceInfo;

public class RingService extends Service {
    static final String CHANNEL="shift_alarm_silent";
    private Ringtone ringtone;
    private Vibrator vibrator;
    private PowerManager.WakeLock wakeLock;
    private static final long[] VIBRATION={0,700,400,700};
    @Override public void onCreate(){super.onCreate(); createChannel();}
    private void acquireWakeLock(){
      try {
        PowerManager pm=(PowerManager)getSystemService(POWER_SERVICE);
        if(pm!=null){
          if(wakeLock==null) wakeLock=pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK,"Budi5ka:Alarm");
          if(!wakeLock.isHeld()) wakeLock.acquire(10*60*60*1000L);
        }
      } catch(Exception e){android.util.Log.w("Budi5ka","Wake lock unavailable",e);}
    }
    private void releaseWakeLock(){
      try { if(wakeLock!=null && wakeLock.isHeld()) wakeLock.release(); } catch(Exception ignored) {}
      wakeLock=null;
    }
    private void createChannel(){
      if(Build.VERSION.SDK_INT>=26){NotificationChannel ch=new NotificationChannel(CHANNEL,"Будильник",NotificationManager.IMPORTANCE_LOW);ch.setDescription("Тихое служебное уведомление активного будильника");ch.enableVibration(false);ch.setSound(null, new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).build());ch.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);NotificationManager nm=(NotificationManager)getSystemService(NOTIFICATION_SERVICE);ch.setBypassDnd(nm!=null && nm.isNotificationPolicyAccessGranted());((NotificationManager)getSystemService(NOTIFICATION_SERVICE)).createNotificationChannel(ch);}
    }
    private void stopSignal(){
      if(ringtone!=null){try{ringtone.stop();}catch(Exception ignored){} ringtone=null;}
      if(vibrator!=null){try{vibrator.cancel();}catch(Exception ignored){} vibrator=null;}
    }
    @Override public int onStartCommand(Intent intent,int flags,int startId){
      stopSignal();
      acquireWakeLock();
      String label=intent==null?"Пора на смену":intent.getStringExtra("label"); if(label==null)label="Пора на смену";
      String key=intent==null?null:intent.getStringExtra("key");
      Intent open=new Intent(this,AlarmActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK|Intent.FLAG_ACTIVITY_CLEAR_TOP).putExtra("label",label).putExtra("key",key);
      PendingIntent full=PendingIntent.getActivity(this,7001,open,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
      Intent stop=new Intent(this,AlarmActionReceiver.class).setAction("STOP").putExtra("label",label).putExtra("key",key);
      PendingIntent stopPi=PendingIntent.getBroadcast(this,7002,stop,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
      Intent snooze=new Intent(this,AlarmActionReceiver.class).setAction("SNOOZE").putExtra("label",label).putExtra("key",key);
      PendingIntent snoozePi=PendingIntent.getBroadcast(this,7003,snooze,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
      Notification.Builder b=Build.VERSION.SDK_INT>=26?new Notification.Builder(this,CHANNEL):new Notification.Builder(this);
      Notification n=b.setSmallIcon(android.R.drawable.ic_lock_idle_alarm).setContentTitle("Подъём!").setContentText(label).setCategory(Notification.CATEGORY_ALARM).setVisibility(Notification.VISIBILITY_PUBLIC).setOngoing(true).setFullScreenIntent(full,true).setContentIntent(full).addAction(android.R.drawable.ic_media_pause,"Отключить",stopPi).addAction(android.R.drawable.ic_media_play,"Отложить",snoozePi).build();
      if(Build.VERSION.SDK_INT>=29)startForeground(7001,n,ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);else startForeground(7001,n);
      if(ShiftPrefs.sound(this)){try{Uri uri=RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM);if(uri==null)uri=RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE);String selected=ShiftPrefs.ringtoneUri(this);
        if(selected!=null){try{uri=Uri.parse(selected);getContentResolver().openAssetFileDescriptor(uri,"r").close();}catch(Exception unavailable){uri=RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM);}}
        ringtone=RingtoneManager.getRingtone(this,uri);
        if(ringtone!=null){
          if(Build.VERSION.SDK_INT>=21)ringtone.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
          if(Build.VERSION.SDK_INT>=28)ringtone.setLooping(true);
          ringtone.play();
        }}catch(Exception ignored){}}
      if(ShiftPrefs.vibrate(this)){try{vibrator=(Vibrator)getSystemService(VIBRATOR_SERVICE);if(vibrator!=null){if(Build.VERSION.SDK_INT>=26)vibrator.vibrate(VibrationEffect.createWaveform(VIBRATION,0));else vibrator.vibrate(VIBRATION,0);}}catch(Exception ignored){}}
      return START_STICKY;
    }
    @Override public void onDestroy(){stopSignal();releaseWakeLock();stopForeground(true);super.onDestroy();}
    @Override public android.os.IBinder onBind(Intent i){return null;}
}
