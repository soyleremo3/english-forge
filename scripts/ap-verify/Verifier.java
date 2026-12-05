import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.PrintStream;
import java.lang.reflect.InvocationTargetException;
import java.lang.reflect.Method;
import java.net.URL;
import java.net.URLClassLoader;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Base64;
import java.util.List;
import java.util.concurrent.atomic.AtomicReference;
import javax.tools.JavaCompiler;
import javax.tools.ToolProvider;

/**
 * AP içerik doğrulayıcısı (docs/AP_SPEC.md bölüm 9). scripts/ap-verify.ts çağırır.
 *
 * Kullanım: java Verifier.java <jobs klasörü> <sonuç dosyası>
 * Her alt klasörde bir Main.java bulunur. Her iş ayrı derlenir ve ayrı sınıf yükleyicide çalışır.
 * Metin dosyaları JVM'in çalışma klasöründe olmalıdır (ap-verify.ts öyle başlatır).
 * Sonuç satırı: ad \t durum \t base64(stdout). Durum: ok | compile_error | exception:Ad | timeout | error
 */
public class Verifier {
  private static final long TIMEOUT_MS = 5000;

  public static void main(String[] args) throws Exception {
    Path jobs = Path.of(args[0]);
    Path out = Path.of(args[1]);
    JavaCompiler compiler = ToolProvider.getSystemJavaCompiler();
    List<String> lines = new ArrayList<>();
    PrintStream realOut = System.out;
    File[] dirs = jobs.toFile().listFiles(File::isDirectory);
    if (dirs == null) dirs = new File[0];
    java.util.Arrays.sort(dirs);
    for (File dir : dirs) {
      String name = dir.getName();
      File src = new File(dir, "Main.java");
      ByteArrayOutputStream compileErr = new ByteArrayOutputStream();
      int rc = compiler.run(null, null, compileErr, "-nowarn", "-encoding", "UTF-8", "-d", dir.getPath(), src.getPath());
      if (rc != 0) {
        lines.add(name + "\tcompile_error\t" + b64(compileErr.toString(StandardCharsets.UTF_8)));
        continue;
      }
      ByteArrayOutputStream buf = new ByteArrayOutputStream();
      AtomicReference<String> status = new AtomicReference<>("ok");
      try (URLClassLoader loader = new URLClassLoader(new URL[] {dir.toURI().toURL()}, Verifier.class.getClassLoader())) {
        Class<?> main = Class.forName("Main", true, loader);
        Method m = main.getMethod("main", String[].class);
        PrintStream capture = new PrintStream(buf, true, StandardCharsets.UTF_8);
        System.setOut(capture);
        Thread t = new Thread(() -> {
          try {
            m.invoke(null, (Object) new String[0]);
          } catch (InvocationTargetException e) {
            status.set("exception:" + e.getCause().getClass().getSimpleName());
          } catch (Throwable e) {
            status.set("error");
          }
        });
        t.setDaemon(true);
        t.start();
        t.join(TIMEOUT_MS);
        if (t.isAlive()) status.set("timeout");
        capture.flush();
      } catch (Throwable e) {
        status.set("error");
      } finally {
        System.setOut(realOut);
      }
      lines.add(name + "\t" + status.get() + "\t" + b64(buf.toString(StandardCharsets.UTF_8)));
    }
    Files.write(out, lines, StandardCharsets.UTF_8);
    realOut.println("verified " + lines.size() + " jobs");
    System.exit(0);
  }

  private static String b64(String s) {
    return Base64.getEncoder().encodeToString(s.getBytes(StandardCharsets.UTF_8));
  }
}
