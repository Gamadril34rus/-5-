package ru.shiftdva.app;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import org.json.JSONArray;
import org.json.JSONObject;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;

final class AlarmScheduler {
    static void cancelAll(Context c) {
        AlarmManager am=(AlarmManager)c.getSystemService(Context.ALARM_SERVICE);
        if(am==null)return;
        JSONArray alarms=ShiftPrefs.alarms(c);
        for(int d=0;d<64;d++){
            LocalDate date=LocalDate.now().plusDays(d);
            for(int i=0;i<alarms.length();i++){
                JSONObject a=alarms.optJSONObject(i);if(a==null)continue;
                int request=(a.optString("id","alarm"+i)+"|"+date).hashCode() & 0x7fffffff;
                PendingIntent old=PendingIntent.getBroadcast(c,request,new Intent(c,AlarmReceiver.class),PendingIntent.FLAG_NO_CREATE|PendingIntent.FLAG_IMMUTABLE);
                if(old!=null){am.cancel(old);old.cancel();}
            }
        }
    }
    static void scheduleAll(Context c) {
        AlarmManager am=(AlarmManager)c.getSystemService(Context.ALARM_SERVICE);
        if (am==null) return;
        JSONArray alarms=ShiftPrefs.alarms(c);
        long now=System.currentTimeMillis();
        // Remove the previous 62-day window before rebuilding it.
        for(int d=0;d<64;d++) {
            LocalDate date=LocalDate.now().plusDays(d);
            for(int i=0;i<alarms.length();i++) {
                JSONObject a=alarms.optJSONObject(i); if(a==null)continue;
                String id=a.optString("id","alarm"+i);
                int request=(id+"|"+date).hashCode() & 0x7fffffff;
                PendingIntent old=PendingIntent.getBroadcast(c,request,new Intent(c,AlarmReceiver.class),PendingIntent.FLAG_NO_CREATE|PendingIntent.FLAG_IMMUTABLE);
                if(old!=null){am.cancel(old);old.cancel();}
            }
        }
        for (int i=0;i<alarms.length();i++) {
            JSONObject a=alarms.optJSONObject(i); if(a==null) continue;
            String id=a.optString("id", "alarm"+i);
            if(!a.optBoolean("enabled",false)) continue;
            int hour=Math.max(0,Math.min(23,a.optInt("hour",6)));
            int minute=Math.max(0,Math.min(59,a.optInt("minute",30)));
            for(int d=0;d<62;d++) {
                LocalDate date=LocalDate.now().plusDays(d);
                if(a.optBoolean("workOnly",true) && !ShiftPrefs.isWorkDay(c,date)) continue;
                long at=LocalDateTime.of(date, java.time.LocalTime.of(hour,minute)).atZone(ZoneId.systemDefault()).toInstant().toEpochMilli();
                if(at<=now+1000) continue;
                int request=(id+"|"+date).hashCode() & 0x7fffffff;
                Intent in=new Intent(c,AlarmReceiver.class).putExtra("alarmId",id).putExtra("label",a.optString("label","Будильник")).putExtra("key",date+"|"+id);
                PendingIntent pi=PendingIntent.getBroadcast(c,request,in,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
                try { if(Build.VERSION.SDK_INT>=23) am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP,at,pi); else am.setExact(AlarmManager.RTC_WAKEUP,at,pi); } catch (SecurityException ignored) { }
            }
        }
    }
    static void scheduleSnooze(Context c, String label) {
        AlarmManager am=(AlarmManager)c.getSystemService(Context.ALARM_SERVICE); if(am==null)return;
        Intent in=new Intent(c,AlarmReceiver.class).putExtra("alarmId","snooze").putExtra("label",label).putExtra("key","snooze:"+System.currentTimeMillis());
        PendingIntent pi=PendingIntent.getBroadcast(c,991827,in,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
        long at=System.currentTimeMillis()+ShiftPrefs.snooze(c)*60_000L;
        try { if(Build.VERSION.SDK_INT>=23)am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP,at,pi); else am.setExact(AlarmManager.RTC_WAKEUP,at,pi); } catch(SecurityException ignored){}
    }
}
