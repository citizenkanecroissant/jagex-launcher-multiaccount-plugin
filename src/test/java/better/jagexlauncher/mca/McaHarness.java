package better.jagexlauncher.mca;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.DirectoryStream;
import java.nio.file.Files;
import java.nio.file.Path;

/**
 * Applies the rules twice to the launcher's page and writes the result for the Node tests. The second time must
 * change nothing.
 */
public class McaHarness {
    public static void main(String[] args) throws Exception {
        String js = Files.readString(newestPage(Path.of(args[0])), StandardCharsets.UTF_8);
        String once = McaPatcher.injectBundle(js);
        String twice = McaPatcher.injectBundle(once);
        boolean ok = !once.equals(js) && twice.equals(once);
        System.out.println("the first time changes the page: " + !once.equals(js)
            + ", the second time changes nothing: " + twice.equals(once));
        for (String marker : new String[] { "/*mca8*/", "/*mca9a*/", "secrets\"),void 0", "no game session ID",
                "/*mca-picker2*/", "/*mca-refresh*/", "/*mca-bridge*/", "/*mca-bye*/", "/*mca-guard*/",
                "window.__mcaPicker=function" }) {
            long c = java.util.regex.Pattern.compile(java.util.regex.Pattern.quote(marker))
                .matcher(twice).results().count();
            int expected = marker.equals("secrets\"),void 0") ? 2 : marker.equals("no game session ID") ? 0 : 1;
            if (c != expected) {
                System.out.println("  [FAIL] " + marker + " is there " + c + " times instead of " + expected);
                ok = false;
            }
        }
        if (!ok) {
            System.exit(1);
        }
        Path out = Path.of(args[1]);
        if (out.getParent() != null) {
            Files.createDirectories(out.getParent());
        }
        Files.writeString(out, twice, StandardCharsets.UTF_8);
        System.out.println("wrote " + args[1]);
    }

    /** The page in a folder written by dumpLauncher: the newest, as older dumps may still be there. */
    static Path newestPage(Path dump) throws IOException {
        Path newest = null;
        if (Files.isDirectory(dump.resolve("assets"))) {
            try (DirectoryStream<Path> pages = Files.newDirectoryStream(dump.resolve("assets"), "index-*.js")) {
                for (Path page : pages) {
                    if (newest == null
                            || Files.getLastModifiedTime(page).compareTo(Files.getLastModifiedTime(newest)) > 0) {
                        newest = page;
                    }
                }
            }
        }
        if (newest == null) {
            throw new IOException("no assets/index-*.js in " + dump + "; run dumpLauncher first");
        }
        return newest;
    }
}
