package better.jagexlauncher.mca;

import better.jagexlauncher.launcher.core.ComponentProvider;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Map;

/**
 * Offers this plugin to the engine, which finds it through META-INF/services. {@code component add mca}
 * applies the rules in patch-rules-mca.json and then calls {@link #postApply}.
 */
public final class McaComponentProvider implements ComponentProvider {

    /** The name to add and remove it by. Never change it: it is in the records of installed launchers. */
    public static final String ID = "mca";
    public static final String LABEL = "Multi-account";
    private static final String RULESET_RESOURCE = "/patch-rules-mca.json";

    @Override
    public String id() {
        return ID;
    }

    @Override
    public String label() {
        return LABEL;
    }

    @Override
    public String description() {
        return "Adds the 'Add Jagex account' dropdown item and account picker";
    }

    @Override
    public int order() {
        return 20;
    }

    @Override
    public String rulesetJson() {
        try (InputStream in = getClass().getResourceAsStream(RULESET_RESOURCE)) {
            if (in == null) {
                System.err.println("mca component: ruleset resource not found: " + RULESET_RESOURCE);
                return null;
            }
            byte[] bytes = in.readAllBytes();
            return new String(bytes, StandardCharsets.UTF_8);
        } catch (IOException e) {
            System.err.println("mca component: could not read ruleset (" + e.getMessage() + ")");
            return null;
        }
    }

    @Override
    public String updateUrl() {
        return McaConfig.load().updateUrl;
    }

    @Override
    public String updateKey() {
        return McaConfig.load().updateKey;
    }

    @Override
    public void postApply(Map<String, byte[]> entries) throws Exception {
        InteropPagePatcher.patchInteropPages(entries);
    }

    @Override
    public Map<String, String> vars() {
        McaConfig cfg = McaConfig.load();
        Map<String, String> v = new HashMap<>();
        v.put("switchLabel", cfg.switchAccountLabel);
        v.put("switchTestId", cfg.switchAccountTestId);
        return v;
    }
}
