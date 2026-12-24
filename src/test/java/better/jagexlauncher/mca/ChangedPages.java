package better.jagexlauncher.mca;

import better.jagexlauncher.launcher.core.Rule;
import better.jagexlauncher.launcher.core.RulesRepository;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;
import java.util.concurrent.ConcurrentSkipListMap;
import java.util.concurrent.ConcurrentSkipListSet;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Tries the rules on pages that differ from the launcher's in one place: every log text and every field name that the
 * ruleset holds on to is changed, one at a time. This shows what a small launcher update can break. Where the rules still
 * fit, the result must be the same as on the unchanged page, except for a part that can be left out. A field that the
 * inserted code uses must always stop the rules.
 *
 * <p>Usage: ChangedPages &lt;dumped launcher&gt; [most that may break]
 */
public class ChangedPages {

    /** A run of words, as in a log text, and a field name with a capital in the middle. */
    private static final Pattern TEXT = Pattern.compile("[A-Za-z]+(?: [A-Za-z]+)+");
    private static final Pattern FIELD = Pattern.compile("(?<![A-Za-z{])[a-z]+(?:[A-Z][a-z]+)+(?![A-Za-z}])");

    /** Part of JavaScript, the browser or Redux, so Jagex cannot change these. */
    private static final Set<String> FIXED = Set.of("async function", "return btoa", "globalThis", "setTimeout", "getState",
        "throw new Error");

    /** Whether nothing was left out of this page. */
    private static boolean complete(String page) {
        return page.contains("/*mca-guard*/") && page.contains("/*mca-name*/") && page.contains(McaConfig.load().switchAccountTestId)
            && !page.contains("QBfn:null") && !page.contains("Jagex credential found but");
    }

    public static void main(String[] args) throws Exception {
        String page = Files.readString(McaHarness.newestPage(Path.of(args[0])), StandardCharsets.UTF_8);
        String rules;
        try (var in = McaPatcher.class.getResourceAsStream("/patch-rules-mca.json")) {
            rules = new String(in.readAllBytes(), StandardCharsets.UTF_8);
        }
        Set<String> anchors = new TreeSet<>();
        Matcher patterns = Pattern.compile("^\\s*(?:\"pattern\": |\"literal\": |\\{\"pattern\": |\\{\"name\".*?\"pattern\": )?\"(.*)\"",
            Pattern.MULTILINE).matcher(rules);
        while (patterns.find()) {
            for (Pattern kind : List.of(TEXT, FIELD)) {
                Matcher m = kind.matcher(patterns.group(1));
                while (m.find()) {
                    if (page.contains(m.group()) && !FIXED.contains(m.group())) {
                        anchors.add(m.group());
                    }
                }
            }
        }
        Set<String> needed = new TreeSet<>();
        for (Rule rule : RulesRepository.parseRules(rules)) {
            needed.addAll(rule.needs);
        }
        anchors.addAll(needed);
        String expected = McaPatcher.injectBundle(page);
        Set<String> without = new ConcurrentSkipListSet<>();
        Set<String> wrong = new ConcurrentSkipListSet<>();
        Map<String, String> broken = new ConcurrentSkipListMap<>();
        anchors.parallelStream().forEach(anchor -> {
            String other = page.replaceAll("(?<![A-Za-z])" + anchor + "(?![A-Za-z])", anchor + "Changed");
            try {
                String result = McaPatcher.injectBundle(other);
                if (!complete(result)) {
                    without.add(anchor);
                } else if (!result.replace(anchor + "Changed", anchor).equals(expected)) {
                    wrong.add(anchor);
                }
            } catch (IllegalStateException e) {
                broken.put(anchor, e.getMessage());
            }
        });
        Set<String> ignored = new TreeSet<>(needed);
        ignored.removeAll(broken.keySet());
        anchors.removeAll(needed);
        broken.keySet().removeAll(needed);
        broken.forEach((anchor, why) -> System.out.println("  breaks when this changes: " + anchor + "\n      "
            + why.lines().skip(why.contains("\n") ? 1 : 0).findFirst().orElse(why).trim().replaceAll("(.{150}).*", "$1...")));
        System.out.println((anchors.size() - broken.size()) + " of " + anchors.size() + " changes are no problem, "
            + without.size() + " of them cost a feature " + without + "; " + broken.size() + " break the plugin");
        System.out.println(needed.size() + " fields that the inserted code uses must stop the plugin when they change");
        if (!ignored.isEmpty() || !wrong.isEmpty()) {
            System.out.println("FAIL: other code than expected after a change of " + wrong + "; not stopped by " + ignored);
            System.exit(1);
        }
        if (args.length > 1 && broken.size() > Integer.parseInt(args[1])) {
            System.out.println("FAIL: at most " + args[1] + " may break it");
            System.exit(1);
        }
    }
}
