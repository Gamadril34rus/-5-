package ru.shiftdva.app;
import android.app.Activity;import android.os.Bundle;import android.content.Intent;import android.graphics.Color;import android.view.Gravity;import android.widget.*;

public class AlarmActivity extends Activity {
 @Override protected void onCreate(Bundle b){super.onCreate(b);getWindow().addFlags( android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON|android.view.WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED|android.view.WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON|android.view.WindowManager.LayoutParams.FLAG_DISMISS_KEYGUARD);
  String label=getIntent().getStringExtra("label");if(label==null)label="Пора на смену";String alarmKey=getIntent().getStringExtra("key");
  LinearLayout root=new LinearLayout(this);root.setOrientation(1);root.setGravity(Gravity.CENTER);root.setPadding(32,40,32,40);root.setBackgroundColor(Color.rgb(12,15,13));
  TextView title=new TextView(this);title.setText("ПОРА ПРОСЫПАТЬСЯ");title.setTextColor(Color.rgb(227,155,59));title.setTextSize(15);title.setGravity(Gravity.CENTER);root.addView(title);
  TextView time=new TextView(this);time.setText(new java.text.SimpleDateFormat("HH:mm",java.util.Locale.getDefault()).format(new java.util.Date()));time.setTextColor(Color.WHITE);time.setTextSize(68);time.setGravity(Gravity.CENTER);root.addView(time);
  TextView desc=new TextView(this);desc.setText(label);desc.setTextColor(Color.LTGRAY);desc.setTextSize(20);desc.setGravity(Gravity.CENTER);root.addView(desc);
  Button snooze=new Button(this);snooze.setText("Отложить на "+ShiftPrefs.snooze(this)+" мин");root.addView(snooze);snooze.setOnClickListener(v->{ShiftPrefs.dismiss(this,alarmKey);stopService(new Intent(this,RingService.class));AlarmScheduler.scheduleSnooze(this,label);finish();});
  Button stop=new Button(this);stop.setText("Отключить будильник");root.addView(stop);stop.setOnClickListener(v->{ShiftPrefs.dismiss(this,alarmKey);stopService(new Intent(this,RingService.class));finish();});setContentView(root);
 }
 @Override public void onBackPressed(){ }
}
