package better.jagexlauncher.mca;

import java.io.InputStream;
import java.util.Properties;

/** The settings in mca.properties: the menu item, and where new versions are. */
public final class McaConfig {

    public final String switchAccountLabel;
    public final String switchAccountTestId;
    public final String updateUrl;
    public final String updateKey;

    private McaConfig(Properties p) {
        this.switchAccountLabel = p.getProperty("spa.switchAccount.label", "Add Jagex account");
        this.switchAccountTestId = p.getProperty("spa.switchAccount.testId",
            "header-dropdown-item-switch-jagex");
        this.updateUrl = p.getProperty("update.url", "").trim();
        this.updateKey = p.getProperty("update.key", "").trim();
    }

    public static McaConfig load() {
        Properties p = new Properties();
        try (InputStream in = McaConfig.class.getResourceAsStream("/mca.properties")) {
            if (in != null) {
                p.load(in);
            }
        } catch (Exception e) {
            // fall back to the defaults
        }
        return new McaConfig(p);
    }
}
