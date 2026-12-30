package com.ziad.chills;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.util.Base64;

import androidx.activity.result.ActivityResult;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.OutputStream;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;

/**
 * Saving a file out of the app.
 *
 * A WebView throws a blob download away, so the backup the app exports would
 * never reach the phone. This hands the bytes to Android's own "save to"
 * picker instead, and writes them where the person chooses.
 *
 * A backup with pictures can be tens of megabytes, so the file is written in
 * pieces rather than as one enormous string: open, then write, write, ...,
 * then close.
 */
@CapacitorPlugin(name = "PuzzleFiles")
public class PuzzleFilesPlugin extends Plugin {

    private final Map<String, OutputStream> streams = new HashMap<>();
    private String pendingName = "puzzle-backup.zip";

    @PluginMethod
    public void open(PluginCall call) {
        String name = call.getString("filename", "puzzle-backup.zip");
        String mime = call.getString("mime", "application/zip");
        pendingName = name;

        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType(mime == null || mime.isEmpty() ? "application/octet-stream" : mime);
        intent.putExtra(Intent.EXTRA_TITLE, name);
        startActivityForResult(call, intent, "picked");
    }

    @ActivityCallback
    private void picked(PluginCall call, ActivityResult result) {
        if (call == null) return;
        Uri uri = null;
        if (result.getResultCode() == Activity.RESULT_OK && result.getData() != null) {
            uri = result.getData().getData();
        }
        if (uri == null) {
            // dismissed: nothing to save, and not an error
            call.resolve(new JSObject());
            return;
        }
        try {
            OutputStream out = getContext().getContentResolver().openOutputStream(uri, "wt");
            if (out == null) {
                call.reject("That place could not be opened for writing.");
                return;
            }
            String token = UUID.randomUUID().toString();
            streams.put(token, out);
            JSObject res = new JSObject();
            res.put("token", token);
            res.put("name", pendingName);
            call.resolve(res);
        } catch (Exception e) {
            call.reject("That place could not be opened for writing.", e);
        }
    }

    @PluginMethod
    public void write(PluginCall call) {
        String token = call.getString("token");
        String data = call.getString("data");
        OutputStream out = token == null ? null : streams.get(token);
        if (out == null) {
            call.reject("That save is no longer open.");
            return;
        }
        if (data == null) {
            call.reject("Nothing to write.");
            return;
        }
        try {
            out.write(Base64.decode(data, Base64.DEFAULT));
            JSObject res = new JSObject();
            res.put("ok", true);
            call.resolve(res);
        } catch (Exception e) {
            call.reject("Writing the file failed.", e);
        }
    }

    @PluginMethod
    public void close(PluginCall call) {
        String token = call.getString("token");
        OutputStream out = token == null ? null : streams.remove(token);
        if (out == null) {
            call.reject("That save is no longer open.");
            return;
        }
        try {
            out.flush();
            out.close();
        } catch (Exception ignored) {
            // the bytes that were written are already in the file
        }
        JSObject res = new JSObject();
        res.put("saved", true);
        res.put("name", pendingName);
        call.resolve(res);
    }

    @PluginMethod
    public void cancel(PluginCall call) {
        String token = call.getString("token");
        OutputStream out = token == null ? null : streams.remove(token);
        if (out != null) {
            try {
                out.close();
            } catch (Exception ignored) {
            }
        }
        call.resolve(new JSObject());
    }
}
