package better.jagexlauncher.mca;

import java.nio.charset.StandardCharsets;
import java.util.Map;

/**
 * Fixes the pages that end a sign-in. They send the answer to the launcher, and the launcher requires every
 * field to be text. After a cancelled or refused sign-in a field is missing, so the page sends null and the
 * launcher shows a network error. The fixed pages send nothing in that case, and the user can try again.
 *
 * <p>A page that is missing or looks different in a newer launcher is left as it is.
 */
public final class InteropPagePatcher {

    private static final String MARKER = "/*mca-schema*/";

    private InteropPagePatcher() {}

    /** Changes the pages in {@code entries}, the launcher's files by name. */
    public static void patchInteropPages(Map<String, byte[]> entries) {
        patchEntry(entries, "oauth.html",
            (
            "      parentWindow.postMessage(\n"
            + "      {\n"
            + "        type: \"authCode\",\n"
            + "        code: searchParams.get(\"code\"),\n"
            + "        state: searchParams.get(\"state\"),\n"
            + "      },\n"
            + "      \"*\",\n"
            + "      );\n"
),
            (
            "      const __mcaCode = searchParams.get(\"code\");\n"
            + "      const __mcaState = searchParams.get(\"state\");\n"
            + "      // Send nothing without a code: null does not pass the check of its messages./*mca-schema*/\n"
            + "      if (__mcaCode !== null && __mcaState !== null) {\n"
            + "        parentWindow.postMessage(\n"
            + "        {\n"
            + "          type: \"authCode\",\n"
            + "          code: __mcaCode,\n"
            + "          state: __mcaState,\n"
            + "        },\n"
            + "        \"*\",\n"
            + "        );\n"
            + "      }\n"
));
        patchEntry(entries, "game_session_server_auth.html",
            (
            "      parentWindow.postMessage(\n"
            + "      {\n"
            + "        type: \"gameSessionServerAuth\",\n"
            + "        id_token: searchParams.get(\"id_token\"),\n"
            + "        state: searchParams.get(\"state\"),\n"
            + "      },\n"
            + "      \"*\",\n"
            + "      );\n"
),
            (
            "      const __mcaIdToken = searchParams.get(\"id_token\");\n"
            + "      const __mcaState2 = searchParams.get(\"state\");\n"
            + "      // Send nothing without a token: null does not pass the check of its messages./*mca-schema*/\n"
            + "      if (__mcaIdToken !== null && __mcaState2 !== null) {\n"
            + "        parentWindow.postMessage(\n"
            + "        {\n"
            + "          type: \"gameSessionServerAuth\",\n"
            + "          id_token: __mcaIdToken,\n"
            + "          state: __mcaState2,\n"
            + "        },\n"
            + "        \"*\",\n"
            + "        );\n"
            + "      }\n"
));
        patchEntry(entries, "game_client_auth.html",
            (
            "      parentWindow.postMessage(\n"
            + "      {\n"
            + "        type: \"gameClientAuth\",\n"
            + "        error: searchParams.get(\"error\"),\n"
            + "        code: searchParams.get(\"code\"),\n"
            + "        state: searchParams.get(\"state\"),\n"
            + "      },\n"
            + "      \"*\",\n"
            + "      );\n"
),
            (
            "      const __mcaCode3 = searchParams.get(\"code\");\n"
            + "      const __mcaState3 = searchParams.get(\"state\");\n"
            + "      // Send nothing without a code: null does not pass the check of its messages./*mca-schema*/\n"
            + "      if (__mcaCode3 !== null && __mcaState3 !== null) {\n"
            + "        parentWindow.postMessage(\n"
            + "        {\n"
            + "          type: \"gameClientAuth\",\n"
            + "          error: searchParams.get(\"error\"),\n"
            + "          code: __mcaCode3,\n"
            + "          state: __mcaState3,\n"
            + "        },\n"
            + "        \"*\",\n"
            + "        );\n"
            + "      }\n"
));
    }

    /** Replaces {@code anchor} in the page {@code name}, unless that was done before. */
    private static void patchEntry(Map<String, byte[]> entries, String name, String anchor, String replacement) {
        byte[] raw = entries.get(name);
        if (raw == null) return;
        String html = new String(raw, StandardCharsets.UTF_8);
        if (html.contains(MARKER)) return;
        int at = html.indexOf(anchor);
        if (at < 0) {
            System.out.println("mca-schema: anchor not found in " + name + "; left unchanged");
            return;
        }
        String patched = html.substring(0, at) + replacement + html.substring(at + anchor.length());
        entries.put(name, patched.getBytes(StandardCharsets.UTF_8));
        System.out.println("mca-schema: patched " + name);
    }
}
