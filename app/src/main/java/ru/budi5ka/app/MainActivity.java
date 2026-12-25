package ru.budi5ka.app;
import android.app.*;
import android.content.*;
import android.os.*;
import android.provider.Settings;
import android.view.*;
import android.widget.*;
import java.util.Calendar;

public class MainActivity extends Activity {
    TimePicker time;
    TextView status;
    @Override public void onCreate(Bundle b) {
        super.onCreate(b);
        LinearLayout root=new LinearLayout(this); root.setOrientation(1); root.setPadding(28,32,28,24);
        root.setBackgroundColor(0xFFF4F1E9);
        TextView title=new TextView(this); title.setText("Буди5ка"); title.setTextSize(32); title.setTextColor(0xFF123F48); title.setGravity(Gravity.CENTER); root.addView(title);
        TextView sub=new TextView(this); sub.setText("Будильник по твоему расписанию"); sub.setTextSize(16); sub.setGravity(Gravity.CENTER); root.addView(sub);
        time=new TimePicker(this); time.setIs24HourView(true); root.addView(time);
        Button save=new Button(this); save.setText("СОХРАНИТЬ БУДИЛЬНИК"); root.addView(save);
        status=new TextView(this); status.setTextSize(16); status.setPadding(0,20,0,0); root.addView(status);
        save.setOnClickListener(v -> schedule());
        setContentView(root);
        if (Build.VERSION.SDK_INT>=33 && checkSelfPermission("android.permission.POST_NOTIFICATIONS")!=0) requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"},2);
        updateStatus();
    }
    void schedule() {
        if (Build.VERSION.SDK_INT>=31 && !getSystemService(AlarmManager.class).canScheduleExactAlarms()) {
            startActivity(new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM)); return;
        }
        Calendar c=Calendar.getInstance(); c.set(Calendar.HOUR_OF_DAY,time.getHour()); c.set(Calendar.MINUTE,time.getMinute()); c.set(Calendar.SECOND,0);
        if(c.getTimeInMillis()<=System.currentTimeMillis()) c.add(Calendar.DAY_OF_YEAR,1);
        getSharedPreferences("budi5ka",0).edit().putLong("next",c.getTimeInMillis()).apply();
        AlarmManager am=getSystemService(AlarmManager.class);
        Intent i=new Intent(this,AlarmReceiver.class);
        PendingIntent pi=PendingIntent.getBroadcast(this,1,i,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
        am.setAlarmClock(new AlarmManager.AlarmClockInfo(c.getTimeInMillis(),PendingIntent.getActivity(this,0,new Intent(this,MainActivity.class),PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE)),pi);
        updateStatus();
    }
    void updateStatus(){ long t=getSharedPreferences("budi5ka",0).getLong("next",0); status.setText(t==0?"Будильник пока не установлен":"Следующий звонок: "+android.text.format.DateFormat.format("dd.MM.yyyy, HH:mm",t)); }
}
