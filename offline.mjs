import fs from "node:fs";
import assert from "node:assert/strict";
const read = (file) => fs.readFileSync(file, "utf8");
const asset = (pattern) =>
  read(
    "dist/assets/" +
      fs.readdirSync("dist/assets").find((file) => pattern.test(file)),
  );
const worker = asset(/^worker-.*\.js$/);
const script = asset(/^index-.*\.js$/).replace(
  /new Worker\(new URL\(new URL\(`worker-.*?import.meta.url\),\{type:`module`\}\)/,
  () =>
    "new Worker(URL.createObjectURL(new Blob([" +
    JSON.stringify(worker) +
    '],{type:"text/javascript"})),{type:"module"})',
);
assert(!script.includes("import.meta.url") && !script.includes("</script"));
const html = read("dist/index.html")
  .replace(/<script .*?<\/script>/, "")
  .replace(
    /<link rel="stylesheet".*?>/,
    () => "<style>" + asset(/\.css$/) + "</style>",
  )
  .replace(
    "</html>",
    () =>
      '<script type="module">' +
      script +
      "</script>\n<!--\n" +
      read("public/NOTICE.txt").replaceAll("--", "—") +
      "\n-->\n</html>",
  );
fs.writeFileSync("GENESIS-WORLD.html", html);
