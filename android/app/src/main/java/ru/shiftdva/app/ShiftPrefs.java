package ru.shiftdva.app;

import android.content.Context;
import android.content.SharedPreferences;
import org.json.JSONArray;
import org.json.JSONObject;
import java.time.LocalDate;
import java.util.UUID;

final class ShiftPrefs {
    static final String FILE = "shift_settings";
    static SharedPreferences p(Context c) { return c.getSharedPreferences(FILE, Context.MODE_PRIVATE); }
    static int work(Context c) { return p(c).getInt("work", 2); }
    static int off(Context c) { return p(c).getInt("off", 2); }
    static String anchor(Context c) { return p(c).getString("anchor", LocalDate.now().toString()); }
    static boolean sound(Context c) { return p(c).getBoolean("sound", true); }
    static boolean vibrate(Context c) { return p(c).getBoolean("vibrate", true); }
    static int snooze(Context c) { return p(c).getInt("snooze", 5); }
    static String ringtoneUri(Context c) { return p(c).getString("ringtone_uri", null); }
    static void setRingtoneUri(Context c, String uri) { p(c).edit().putString("ringtone_uri", uri).apply(); }
    static JSONArray alarms(Context c) {
        try { return new JSONArray(p(c).getString("alarms", "")); } catch (Exception e) {
            JSONArray a = new JSONArray();
            a.put(alarm("main", "На смену", 6, 30, true, true));
            return a;
        }
    }
    static JSONObject alarm(String id, String label, int hour, int minute, boolean enabled, boolean workOnly) {
        JSONObject o = new JSONObject();
        try { o.put("id", id); o.put("label", label); o.put("hour", hour); o.put("minute", minute); o.put("enabled", enabled); o.put("workOnly", workOnly); } catch (Exception ignored) {}
        return o;
    }
    static void save(Context c, int work, int off, String anchor, JSONArray alarms, boolean sound, boolean vibrate, int snooze) {
        AlarmScheduler.cancelAll(c);
        p(c).edit().putInt("work", work).putInt("off", off).putString("anchor", anchor).putString("alarms", alarms.toString()).putBoolean("sound", sound).putBoolean("vibrate", vibrate).putInt("snooze", snooze).apply();
        AlarmScheduler.scheduleAll(c);
    }
    static void dismiss(Context c, String key) {
        if (key == null || key.isEmpty()) return;
        JSONArray old;
        try { old = new JSONArray(p(c).getString("dismissed", "[]")); }
        catch (Exception e) { old = new JSONArray(); }
        for (int i = 0; i < old.length(); i++) if (key.equals(old.optString(i))) return;
        old.put(key);
        JSONArray keep = new JSONArray();
        int start = Math.max(0, old.length() - 40);
        for (int i = start; i < old.length(); i++) keep.put(old.optString(i));
        p(c).edit().putString("dismissed", keep.toString()).apply();
    }
    static JSONArray dismissed(Context c) {
        try { return new JSONArray(p(c).getString("dismissed", "[]")); }
        catch (Exception e) { return new JSONArray(); }
    }
    static boolean isWorkDay(Context c, LocalDate date) {
        LocalDate anchorDate;
        try { anchorDate = LocalDate.parse(anchor(c)); } catch (Exception e) { anchorDate = LocalDate.now(); }
        int cycle = Math.max(2, work(c) + off(c));
        int pos = Math.floorMod((int)(date.toEpochDay() - anchorDate.toEpochDay()), cycle);
        return pos < work(c);
    }
    static String todayStatus(Context c) {
        if (isWorkDay(c, LocalDate.now())) {
            LocalDate a; try { a=LocalDate.parse(anchor(c)); } catch(Exception e){a=LocalDate.now();}
            int pos=Math.floorMod((int)(LocalDate.now().toEpochDay()-a.toEpochDay()), Math.max(2,work(c)+off(c)));
            return "Рабочий день · " + (pos+1) + " из " + work(c);
        }
        return "Выходной";
    }
}
