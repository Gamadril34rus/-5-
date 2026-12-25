package ru.shiftdva.app;

import android.Manifest;
import android.app.Activity;
import android.app.AlarmManager;
import android.app.NotificationManager;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.webkit.WebResourceRequest;
import androidx.webkit.WebViewAssetLoader;
import android.widget.Toast;
import org.json.JSONArray;
import org.json.JSONObject;

public class MainActivity extends Activity {
    private WebView web;
    private static final int REQ_NOTIFICATIONS = 51;
    private static final int REQ_RINGTONE = 52;
    private boolean setupLaunching = false;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().setStatusBarColor(0xFF0C0F0D);
        getWindow().setNavigationBarColor(0xFF0C0F0D);
        getWindow().getDecorView().setSystemUiVisibility(0);
        web = new WebView(this);
        web.setBackgroundColor(0xFF0C0F0D);
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setAllowFileAccessFromFileURLs(false);
        settings.setAllowUniversalAccessFromFileURLs(false);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setSupportZoom(false);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        settings.setTextZoom(100);
        WebViewAssetLoader assetLoader = new WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this))
            .build();
        web.setWebViewClient(new WebViewClient() {
            @Override public android.webkit.WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                return assetLoader.shouldInterceptRequest(request.getUrl());
            }
        });
        web.setWebChromeClient(new WebChromeClient());
        web.addJavascriptInterface(new NativeBridge(this), "Budi5ka");
        setContentView(web);
        web.loadUrl("https://appassets.androidplatform.net/assets/public/index.html");
        advanceFirstRunSetup();
        AlarmScheduler.scheduleAll(this);
    }

    private void advanceFirstRunSetup() {
        if (setupLaunching) return;
        android.content.SharedPreferences p=getSharedPreferences("first_run_setup",MODE_PRIVATE);
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED && !p.getBoolean("notifications_asked",false)) {
            p.edit().putBoolean("notifications_asked",true).apply();
            requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS},REQ_NOTIFICATIONS); return;
        }
        if (Build.VERSION.SDK_INT >= 31) {
            AlarmManager am=(AlarmManager)getSystemService(ALARM_SERVICE);
            if(am!=null && !am.canScheduleExactAlarms() && !p.getBoolean("exact_asked",false)) {
                p.edit().putBoolean("exact_asked",true).apply(); setupLaunching=true;
                try { startActivity(new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM,Uri.parse("package:"+getPackageName()))); }
                catch(Exception e){setupLaunching=false;} return;
            }
        }
        if (Build.VERSION.SDK_INT >= 34) {
            NotificationManager nm=(NotificationManager)getSystemService(NOTIFICATION_SERVICE);
            if(nm!=null && !nm.canUseFullScreenIntent() && !p.getBoolean("fullscreen_asked",false)) {
                p.edit().putBoolean("fullscreen_asked",true).apply(); setupLaunching=true;
                try { startActivity(new Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT,Uri.parse("package:"+getPackageName()))); }
                catch(Exception e){setupLaunching=false;} return;
            }
        }
        NotificationManager nm=(NotificationManager)getSystemService(NOTIFICATION_SERVICE);
        if(nm!=null && !nm.isNotificationPolicyAccessGranted() && !p.getBoolean("dnd_asked",false)) {
            p.edit().putBoolean("dnd_asked",true).apply(); setupLaunching=true;
            try { startActivity(new Intent(Settings.ACTION_NOTIFICATION_POLICY_ACCESS_SETTINGS)); }
            catch(Exception e){setupLaunching=false;} return;
        }
        p.edit().putBoolean("complete",true).apply();
    }

    @Override protected void onActivityResult(int requestCode,int resultCode,Intent data) {
        super.onActivityResult(requestCode,resultCode,data);
        if(requestCode==REQ_RINGTONE && resultCode==RESULT_OK && data!=null && data.getData()!=null) {
            Uri uri=data.getData();
            try {
                getContentResolver().takePersistableUriPermission(uri,Intent.FLAG_GRANT_READ_URI_PERMISSION);
                ShiftPrefs.setRingtoneUri(this,uri.toString());
                if(web!=null) web.evaluateJavascript("window.dispatchEvent(new CustomEvent('budi5ka-ringtone-selected'))",null);
                Toast.makeText(this,"Мелодия сохранена",Toast.LENGTH_SHORT).show();
            } catch(Exception e){Toast.makeText(this,"Не удалось сохранить доступ к файлу",Toast.LENGTH_LONG).show();}
        }
    }

    @Override protected void onResume() {
        super.onResume();
        if (web != null) {
            web.onResume();
            web.evaluateJavascript("window.Budi5kaSyncDismissed && window.Budi5kaSyncDismissed()", null);
        }
        AlarmScheduler.scheduleAll(this);
        setupLaunching=false;
        advanceFirstRunSetup();
    }
    @Override protected void onPause() { if (web != null) web.onPause(); super.onPause(); }
    @Override public void onBackPressed() { if (web != null && web.canGoBack()) web.goBack(); else super.onBackPressed(); }

    public static final class NativeBridge {
        private final MainActivity activity;
        NativeBridge(MainActivity a) { activity = a; }
        @JavascriptInterface public String getPlatform() { return "android"; }
        @JavascriptInterface public String getDismissedKeys() { return ShiftPrefs.dismissed(activity).toString(); }
        @JavascriptInterface public void syncAlarms(String json) {
            try {
                JSONObject data = new JSONObject(json);
                JSONArray incoming = data.optJSONArray("alarms");
                JSONArray clean = new JSONArray();
                if (incoming != null) for (int i=0; i<Math.min(3,incoming.length()); i++) {
                    JSONObject a = incoming.optJSONObject(i); if (a == null) continue;
                    clean.put(ShiftPrefs.alarm(a.optString("id", "alarm"+i), a.optString("label", "Будильник"),
                        Math.max(0,Math.min(23,a.optInt("hour",6))), Math.max(0,Math.min(59,a.optInt("minute",30))),
                        a.optBoolean("enabled",false), a.optBoolean("workOnly",true)));
                }
                int work = Math.max(1,Math.min(14,data.optInt("workDays",2)));
                int off = Math.max(1,Math.min(14,data.optInt("offDays",2)));
                String anchor = data.optString("anchorISO", java.time.LocalDate.now().toString());
                int snooze = Math.max(1,Math.min(30,data.optInt("snoozeMin",5)));
                ShiftPrefs.save(activity,work,off,anchor,clean,data.optBoolean("sound",true),data.optBoolean("vibrate",true),snooze);
            } catch (Exception e) { android.util.Log.e("Budi5ka", "Invalid alarm sync", e); }
        }
        @JavascriptInterface public void chooseRingtone() {
            activity.runOnUiThread(() -> {
                Intent pick=new Intent(Intent.ACTION_OPEN_DOCUMENT);
                pick.addCategory(Intent.CATEGORY_OPENABLE);
                pick.setType("audio/*");
                pick.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION|Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);
                activity.startActivityForResult(pick,REQ_RINGTONE);
            });
        }
        @JavascriptInterface public String getRingtoneName() {
            String uri=ShiftPrefs.ringtoneUri(activity);
            if(uri==null)return "Системная мелодия"; try { android.media.Ringtone tone=android.media.RingtoneManager.getRingtone(activity,Uri.parse(uri)); return tone==null?"Выбранный аудиофайл":tone.getTitle(activity); } catch(Exception e){return "Выбранный аудиофайл";}
        }
        @JavascriptInterface public boolean hasDndAccess() { NotificationManager nm=(NotificationManager)activity.getSystemService(NOTIFICATION_SERVICE); return nm!=null && nm.isNotificationPolicyAccessGranted(); }
        @JavascriptInterface public void requestDndAccess() {
            activity.runOnUiThread(() -> {
                NotificationManager nm=(NotificationManager)activity.getSystemService(NOTIFICATION_SERVICE);
                if(nm!=null && !nm.isNotificationPolicyAccessGranted())
                    activity.startActivity(new Intent(Settings.ACTION_NOTIFICATION_POLICY_ACCESS_SETTINGS));
                else Toast.makeText(activity,"Доступ уже разрешён",Toast.LENGTH_SHORT).show();
            });
        }
        @JavascriptInterface public void requestExactAlarmPermission() {
            activity.runOnUiThread(() -> {
                if (Build.VERSION.SDK_INT >= 31) {
                    AlarmManager manager = (AlarmManager) activity.getSystemService(Context.ALARM_SERVICE);
                    if (manager != null && !manager.canScheduleExactAlarms()) {
                        try { activity.startActivity(new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, Uri.parse("package:" + activity.getPackageName()))); }
                        catch (Exception ignored) { activity.startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + activity.getPackageName()))); }
                    } else {
                        Toast.makeText(activity, "Точные будильники уже разрешены", Toast.LENGTH_SHORT).show();
                    }
                } else {
                    Toast.makeText(activity, "Для этой версии Android отдельное разрешение не требуется", Toast.LENGTH_SHORT).show();
                }
            });
        }
        @JavascriptInterface public void openAlarmSettings() {
            activity.runOnUiThread(() -> { try { activity.startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:"+activity.getPackageName()))); } catch(Exception ignored) {} });
        }
        @JavascriptInterface public void requestFullScreenIntentPermission() {
            activity.runOnUiThread(() -> {
                if (Build.VERSION.SDK_INT >= 34) {
                    NotificationManager nm = (NotificationManager) activity.getSystemService(Context.NOTIFICATION_SERVICE);
                    if (nm != null && !nm.canUseFullScreenIntent()) {
                        try { activity.startActivity(new Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT, Uri.parse("package:" + activity.getPackageName()))); }
                        catch (Exception ignored) { activity.startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + activity.getPackageName()))); }
                    } else {
                        Toast.makeText(activity, "Полноэкранные уведомления уже разрешены", Toast.LENGTH_SHORT).show();
                    }
                } else {
                    Toast.makeText(activity, "Для этой версии Android отдельное разрешение не требуется", Toast.LENGTH_SHORT).show();
                }
            });
        }
        @JavascriptInterface public void testAlarm() {
            Intent service = new Intent(activity, RingService.class).putExtra("label", "Проверка звонка");
            try { if (Build.VERSION.SDK_INT >= 26) activity.startForegroundService(service); else activity.startService(service); }
            catch (Exception e) { android.util.Log.e("Budi5ka", "Cannot start test alarm", e); }
        }
        @JavascriptInterface public void stopAlarm() {
            activity.stopService(new Intent(activity, RingService.class));
        }
        @JavascriptInterface public void snoozeAlarm(String label) {
            activity.stopService(new Intent(activity, RingService.class));
            AlarmScheduler.scheduleSnooze(activity, label == null ? "Будильник" : label);
        }
    }
}
