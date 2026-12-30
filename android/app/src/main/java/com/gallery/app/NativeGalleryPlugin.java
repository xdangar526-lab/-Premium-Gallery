package com.gallery.app;

import android.Manifest;
import android.content.ContentResolver;
import android.content.ContentUris;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.provider.MediaStore;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

@CapacitorPlugin(
    name = "NativeGallery",
    permissions = {
        @Permission(
            alias = "images",
            strings = { Manifest.permission.READ_MEDIA_IMAGES }
        ),
        @Permission(
            alias = "videos",
            strings = { Manifest.permission.READ_MEDIA_VIDEO }
        ),
        @Permission(
            alias = "storage",
            strings = { Manifest.permission.READ_EXTERNAL_STORAGE }
        )
    }
)
public class NativeGalleryPlugin extends Plugin {

    private boolean hasMediaPermission() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            return getPermissionState("images") == PermissionState.GRANTED
                || getPermissionState("videos") == PermissionState.GRANTED;
        }
        return getPermissionState("storage") == PermissionState.GRANTED;
    }

    @PluginMethod
    public void checkMediaPermissions(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("granted", hasMediaPermission());
        call.resolve(ret);
    }

    @PluginMethod
    public void requestMediaPermissions(PluginCall call) {
        if (hasMediaPermission()) {
            JSObject ret = new JSObject();
            ret.put("granted", true);
            call.resolve(ret);
            return;
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            requestPermissionForAliases(new String[]{"images", "videos"}, call, "permissionCallback");
        } else {
            requestPermissionForAlias("storage", call, "permissionCallback");
        }
    }

    @PermissionCallback
    private void permissionCallback(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("granted", hasMediaPermission());
        call.resolve(ret);
    }

    @PluginMethod
    public void getAllMedia(PluginCall call) {
        if (!hasMediaPermission()) {
            call.reject("Media permission not granted");
            return;
        }

        getBridge().execute(() -> {
            JSArray items = new JSArray();
            ContentResolver resolver = getContext().getContentResolver();

            queryImages(resolver, items);
            queryVideos(resolver, items);

            JSObject ret = new JSObject();
            ret.put("items", items);
            call.resolve(ret);
        });
    }

    private void queryImages(ContentResolver resolver, JSArray out) {
        Uri uri = MediaStore.Images.Media.EXTERNAL_CONTENT_URI;
        String[] projection = new String[]{
            MediaStore.Images.Media._ID,
            MediaStore.Images.Media.DISPLAY_NAME,
            MediaStore.Images.Media.MIME_TYPE,
            MediaStore.Images.Media.SIZE,
            MediaStore.Images.Media.WIDTH,
            MediaStore.Images.Media.HEIGHT,
            MediaStore.Images.Media.DATE_MODIFIED,
            MediaStore.Images.Media.BUCKET_DISPLAY_NAME,
            MediaStore.Images.Media.DATA
        };

        String sortOrder = MediaStore.Images.Media.DATE_MODIFIED + " DESC";

        try (Cursor cursor = resolver.query(uri, projection, null, null, sortOrder)) {
            if (cursor == null) return;

            int idCol = cursor.getColumnIndexOrThrow(MediaStore.Images.Media._ID);
            int nameCol = cursor.getColumnIndexOrThrow(MediaStore.Images.Media.DISPLAY_NAME);
            int mimeCol = cursor.getColumnIndexOrThrow(MediaStore.Images.Media.MIME_TYPE);
            int sizeCol = cursor.getColumnIndexOrThrow(MediaStore.Images.Media.SIZE);
            int widthCol = cursor.getColumnIndex(MediaStore.Images.Media.WIDTH);
            int heightCol = cursor.getColumnIndex(MediaStore.Images.Media.HEIGHT);
            int dateCol = cursor.getColumnIndexOrThrow(MediaStore.Images.Media.DATE_MODIFIED);
            int bucketCol = cursor.getColumnIndex(MediaStore.Images.Media.BUCKET_DISPLAY_NAME);
            int dataCol = cursor.getColumnIndex(MediaStore.Images.Media.DATA);

            while (cursor.moveToNext()) {
                long id = cursor.getLong(idCol);
                Uri contentUri = ContentUris.withAppendedId(uri, id);
                String name = cursor.getString(nameCol);
                String mime = cursor.getString(mimeCol);
                long size = cursor.getLong(sizeCol);
                int width = widthCol >= 0 ? cursor.getInt(widthCol) : 0;
                int height = heightCol >= 0 ? cursor.getInt(heightCol) : 0;
                long dateModMs = cursor.getLong(dateCol) * 1000L;
                String bucket = bucketCol >= 0 ? cursor.getString(bucketCol) : "";
                String path = dataCol >= 0 ? cursor.getString(dataCol) : "";

                JSObject obj = new JSObject();
                obj.put("id", "native_img_" + id);
                obj.put("uri", contentUri.toString());
                obj.put("path", path != null ? path : "");
                obj.put("name", name != null ? name : ("IMG_" + id + ".jpg"));
                obj.put("mimeType", mime != null ? mime : "image/jpeg");
                obj.put("size", size);
                obj.put("width", width);
                obj.put("height", height);
                obj.put("createdAt", dateModMs);
                obj.put("bucket", bucket != null ? bucket : "");
                obj.put("isVideo", false);
                out.put(obj);
            }
        }
    }

    private void queryVideos(ContentResolver resolver, JSArray out) {
        Uri uri = MediaStore.Video.Media.EXTERNAL_CONTENT_URI;
        String[] projection = new String[]{
            MediaStore.Video.Media._ID,
            MediaStore.Video.Media.DISPLAY_NAME,
            MediaStore.Video.Media.MIME_TYPE,
            MediaStore.Video.Media.SIZE,
            MediaStore.Video.Media.WIDTH,
            MediaStore.Video.Media.HEIGHT,
            MediaStore.Video.Media.DURATION,
            MediaStore.Video.Media.DATE_MODIFIED,
            MediaStore.Video.Media.BUCKET_DISPLAY_NAME,
            MediaStore.Video.Media.DATA
        };

        String sortOrder = MediaStore.Video.Media.DATE_MODIFIED + " DESC";

        try (Cursor cursor = resolver.query(uri, projection, null, null, sortOrder)) {
            if (cursor == null) return;

            int idCol = cursor.getColumnIndexOrThrow(MediaStore.Video.Media._ID);
            int nameCol = cursor.getColumnIndexOrThrow(MediaStore.Video.Media.DISPLAY_NAME);
            int mimeCol = cursor.getColumnIndexOrThrow(MediaStore.Video.Media.MIME_TYPE);
            int sizeCol = cursor.getColumnIndexOrThrow(MediaStore.Video.Media.SIZE);
            int widthCol = cursor.getColumnIndex(MediaStore.Video.Media.WIDTH);
            int heightCol = cursor.getColumnIndex(MediaStore.Video.Media.HEIGHT);
            int durCol = cursor.getColumnIndex(MediaStore.Video.Media.DURATION);
            int dateCol = cursor.getColumnIndexOrThrow(MediaStore.Video.Media.DATE_MODIFIED);
            int bucketCol = cursor.getColumnIndex(MediaStore.Video.Media.BUCKET_DISPLAY_NAME);
            int dataCol = cursor.getColumnIndex(MediaStore.Video.Media.DATA);

            while (cursor.moveToNext()) {
                long id = cursor.getLong(idCol);
                Uri contentUri = ContentUris.withAppendedId(uri, id);
                String name = cursor.getString(nameCol);
                String mime = cursor.getString(mimeCol);
                long size = cursor.getLong(sizeCol);
                int width = widthCol >= 0 ? cursor.getInt(widthCol) : 0;
                int height = heightCol >= 0 ? cursor.getInt(heightCol) : 0;
                double durationSec = durCol >= 0 ? cursor.getLong(durCol) / 1000.0 : 0.0;
                long dateModMs = cursor.getLong(dateCol) * 1000L;
                String bucket = bucketCol >= 0 ? cursor.getString(bucketCol) : "";
                String path = dataCol >= 0 ? cursor.getString(dataCol) : "";

                JSObject obj = new JSObject();
                obj.put("id", "native_vid_" + id);
                obj.put("uri", contentUri.toString());
                obj.put("path", path != null ? path : "");
                obj.put("name", name != null ? name : ("VID_" + id + ".mp4"));
                obj.put("mimeType", mime != null ? mime : "video/mp4");
                obj.put("size", size);
                obj.put("width", width);
                obj.put("height", height);
                obj.put("duration", durationSec);
                obj.put("createdAt", dateModMs);
                obj.put("bucket", bucket != null ? bucket : "");
                obj.put("isVideo", true);
                out.put(obj);
            }
        }
    }
}
