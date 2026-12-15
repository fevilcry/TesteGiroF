package br.com.gironarua.app;

import android.util.AtomicFile;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.File;
import java.io.FileNotFoundException;
import java.io.FileOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;

@CapacitorPlugin(name = "AccountInstallation")
public class AccountInstallationPlugin extends Plugin {
    @PluginMethod
    public synchronized void secret(PluginCall call) {
        AtomicFile store = new AtomicFile(new File(getContext().getNoBackupFilesDir(), "account-installation"));
        try {
            String value;
            try {
                value = new String(store.readFully(), StandardCharsets.US_ASCII);
            } catch (FileNotFoundException ignored) {
                value = "";
            }
            if (!value.matches("[a-f0-9]{64}")) {
                value = createSecret();
                FileOutputStream output = store.startWrite();
                try {
                    output.write(value.getBytes(StandardCharsets.US_ASCII));
                    store.finishWrite(output);
                } catch (IOException error) {
                    store.failWrite(output);
                    throw error;
                }
            }
            JSObject result = new JSObject();
            result.put("value", value);
            call.resolve(result);
        } catch (IOException error) {
            call.reject("Não foi possível guardar a credencial da instalação.");
        }
    }

    private String createSecret() {
        byte[] bytes = new byte[32];
        new SecureRandom().nextBytes(bytes);
        StringBuilder hex = new StringBuilder(64);
        for (byte value : bytes) {
            hex.append(Character.forDigit((value & 0xff) >>> 4, 16));
            hex.append(Character.forDigit(value & 0x0f, 16));
        }
        return hex.toString();
    }
}
