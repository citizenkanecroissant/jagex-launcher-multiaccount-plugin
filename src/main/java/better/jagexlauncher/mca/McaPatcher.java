package better.jagexlauncher.mca;

import better.jagexlauncher.launcher.core.Bytes;
import better.jagexlauncher.launcher.core.Datastore;
import better.jagexlauncher.launcher.core.PatchOps;
import better.jagexlauncher.launcher.core.Rule;
import better.jagexlauncher.launcher.core.RuleEngine;
import better.jagexlauncher.launcher.core.RulesRepository;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Applies the same changes as the component, directly to a launcher. For developing: it keeps no stock copy
 * and no records, so the engine cannot remove them.
 *
 * <pre>
 *   patch   &lt;launcher.exe&gt;    changes the launcher
 *   install &lt;launcher.exe&gt;    the same, unless it was done before
 *   verify  &lt;launcher.exe&gt;    reports which changes are present
 * </pre>
 *
 * {@code installed} instead of a path is the launcher on this PC. {@code verify} also takes a channel of Jagex's update
 * server, such as {@code production}.
 */
public final class McaPatcher {

    private static final McaConfig CONFIG = McaConfig.load();
    private static final String RULESET = "patch-rules-mca.json";

    private McaPatcher() {}

    public static void main(String[] args) throws Exception {
        String ruleset = RULESET;
        List<String> rest = new ArrayList<>();
        for (String a : args) {
            if (a.startsWith("--ruleset=")) {
                ruleset = a.substring("--ruleset=".length());
            } else if (!a.startsWith("--")) {
                rest.add(a);
            }
        }
        PatchOps.require(!rest.isEmpty(),
            "patch <launcher.exe> | install <launcher.exe> | verify <launcher.exe>");
        String cmd = rest.get(0);
        switch (cmd) {
            case "patch": {
                PatchOps.require(rest.size() >= 2, "patch <launcher.exe>");
                Path exe = PatchOps.launcherToChange(rest.get(1));
                Files.write(exe, patch(Files.readAllBytes(exe), ruleset));
                System.out.println("mca: multi-account edits applied to " + exe.getFileName());
                break;
            }
            case "install": {
                PatchOps.require(rest.size() >= 2, "install <launcher.exe>");
                install(PatchOps.launcherToChange(rest.get(1)), ruleset);
                break;
            }
            case "verify": {
                PatchOps.require(rest.size() >= 2, "verify <launcher.exe>");
                verify(PatchOps.launcher(rest.get(1)));
                break;
            }
            default:
                System.err.println("mca: unknown command " + cmd);
                System.exit(2);
        }
    }

    /** Returns {@code data}, a launcher, with the changes applied. */
    public static byte[] patch(byte[] data, String ruleset) throws Exception {
        Datastore.Blob blob = Datastore.splitBlob(data);
        Map<String, byte[]> entries = Datastore.readZip(Datastore.decryptZip(blob));
        String jsName = Datastore.findBundle(entries);
        if (jsName == null) {
            throw new IllegalStateException("SPA bundle assets/index-*.js not found");
        }
        String js = new String(entries.get(jsName), StandardCharsets.UTF_8);
        entries.put(jsName, injectBundle(js, ruleset).getBytes(StandardCharsets.UTF_8));
        InteropPagePatcher.patchInteropPages(entries);
        byte[] newBlob = Datastore.encryptBlob(blob, Datastore.writeZip(entries));
        return Bytes.concat(blob.prefix, newBlob);
    }

    /** Applies the rules to the page only. */
    public static String injectBundle(String js, String ruleset) {
        List<Rule> rules = RulesRepository.parseRules(RulesRepository.loadText(ruleset));
        return RuleEngine.apply(js, rules, vars(), new StringBuilder());
    }

    public static String injectBundle(String js) {
        return injectBundle(js, RULESET);
    }

    /** Changes the launcher unless it was done before. */
    public static void install(Path exe, String ruleset) throws Exception {
        byte[] data = Files.readAllBytes(exe);
        if (hasMarkers(data)) {
            System.out.println("mca: multi-account edits already present in " + exe.getFileName()
                + "; left unchanged");
            return;
        }
        Files.write(exe, patch(data, ruleset));
        System.out.println("mca: multi-account edits applied to " + exe.getFileName());
    }

    /** Whether the launcher has the account picker. */
    public static boolean hasMarkers(byte[] data) throws Exception {
        Datastore.Blob blob = Datastore.splitBlob(data);
        Map<String, byte[]> entries = Datastore.readZip(Datastore.decryptZip(blob));
        String jsName = Datastore.findBundle(entries);
        if (jsName == null) {
            return false;
        }
        String js = new String(entries.get(jsName), StandardCharsets.UTF_8);
        return js.contains("/*mca-picker2*/") || js.contains("/*mca-bridge*/");
    }

    private static void verify(Path exe) throws Exception {
        Datastore.Blob blob = Datastore.splitBlob(Files.readAllBytes(exe));
        Map<String, byte[]> entries = Datastore.readZip(Datastore.decryptZip(blob));
        String jsName = Datastore.findBundle(entries);
        if (jsName == null) {
            System.out.println("mca: SPA bundle not found");
            return;
        }
        String js = new String(entries.get(jsName), StandardCharsets.UTF_8);
        System.out.println("mca: bundle " + jsName);
        for (Rule rule : RulesRepository.parseRules(RulesRepository.loadText(RULESET))) {
            if (rule.marker != null) {
                String marker = rule.marker.replace("{{switchTestId}}", CONFIG.switchAccountTestId);
                System.out.println("  " + rule.id + ": " + (js.contains(marker) ? "present" : "absent"));
            }
        }
        // This one is in the sign-in pages, not in the bundle.
        boolean schema = entries.entrySet().stream().anyMatch(e -> e.getKey().endsWith(".html")
            && new String(e.getValue(), StandardCharsets.UTF_8).contains("/*mca-schema*/"));
        System.out.println("  sign-in pages: " + (schema ? "present" : "absent"));
    }

    private static Map<String, String> vars() {
        Map<String, String> v = new LinkedHashMap<>();
        v.put("switchLabel", CONFIG.switchAccountLabel);
        v.put("switchTestId", CONFIG.switchAccountTestId);
        return v;
    }
}
