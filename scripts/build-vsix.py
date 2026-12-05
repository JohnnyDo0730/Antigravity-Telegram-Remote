#!/usr/bin/env python3
import glob
import json
import os
import zipfile

ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
EXT_DIR = os.path.join(ROOT_DIR, "packages", "extension")
DIST_DIR = os.path.join(ROOT_DIR, "dist")
os.makedirs(DIST_DIR, exist_ok=True)

with open(os.path.join(EXT_DIR, "package.json"), "r", encoding="utf-8") as f:
    pkg = json.load(f)

NAME = pkg["name"]
VERSION = pkg["version"]
PUBLISHER = pkg["publisher"]
DISPLAY_NAME = pkg["displayName"]
DESCRIPTION = pkg["description"]
ICON_REL = (pkg.get("icon") or "").replace("\\", "/").lstrip("./")
CATEGORIES = ",".join(pkg.get("categories") or ["Other"])
OUT_VSIX = os.path.join(DIST_DIR, f"{NAME}-{VERSION}.vsix")

REPO_URL = "https://github.com/JohnnyDo0730/Antigravity-Telegram-Remote"
REPO_BLOB_BASE = f"{REPO_URL}/blob/main"
REPO_RAW_BASE = "https://raw.githubusercontent.com/JohnnyDo0730/Antigravity-Telegram-Remote/main"

README_PATH = os.path.join(ROOT_DIR, "README.md")
LICENSE_PATH = os.path.join(ROOT_DIR, "LICENSE")
HAS_README = os.path.exists(README_PATH)
HAS_LICENSE = os.path.exists(LICENSE_PATH)

LICENSE_OVERRIDE = (
    '\n  <Override PartName="/extension/LICENSE" ContentType="text/plain"/>'
    if HAS_LICENSE
    else ""
)

CONTENT_TYPES = f"""<?xml version="1.0" encoding="utf-8"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension=".json" ContentType="application/json"/>
  <Default Extension=".js" ContentType="application/javascript"/>
  <Default Extension=".map" ContentType="application/json"/>
  <Default Extension=".md" ContentType="text/markdown"/>
  <Default Extension=".png" ContentType="image/png"/>
  <Default Extension=".vsixmanifest" ContentType="text/xml"/>{LICENSE_OVERRIDE}
</Types>
"""

ICON_METADATA = f"\n    <Icon>extension/{ICON_REL}</Icon>" if ICON_REL else ""
LICENSE_METADATA = "\n    <License>extension/LICENSE</License>" if HAS_LICENSE else ""
ICON_ASSET = (
    f'\n    <Asset Type="Microsoft.VisualStudio.Services.Icons.Default" Path="extension/{ICON_REL}" Addressable="true" />'
    if ICON_REL
    else ""
)
README_ASSET = (
    '\n    <Asset Type="Microsoft.VisualStudio.Services.Content.Details" Path="extension/README.md" Addressable="true" />'
    if HAS_README
    else ""
)
LICENSE_ASSET = (
    '\n    <Asset Type="Microsoft.VisualStudio.Services.Content.License" Path="extension/LICENSE" Addressable="true" />'
    if HAS_LICENSE
    else ""
)

VSIX_MANIFEST = f"""<?xml version="1.0" encoding="utf-8"?>
<PackageManifest Version="2.0.0" xmlns="http://schemas.microsoft.com/developer/vsx-schema/2011" xmlns:d="http://schemas.microsoft.com/developer/vsx-schema-design/2011">
  <Metadata>
    <Identity Language="en-US" Id="{NAME}" Version="{VERSION}" Publisher="{PUBLISHER}" />
    <DisplayName>{DISPLAY_NAME}</DisplayName>
    <Description xml:space="preserve">{DESCRIPTION}</Description>
    <Categories>{CATEGORIES}</Categories>{ICON_METADATA}{LICENSE_METADATA}
    <Properties>
      <Property Id="Microsoft.VisualStudio.Services.Links.Source" Value="{REPO_URL}" />
      <Property Id="Microsoft.VisualStudio.Services.Links.Getstarted" Value="{REPO_URL}#readme" />
      <Property Id="Microsoft.VisualStudio.Services.Links.Support" Value="{REPO_URL}/issues" />
    </Properties>
  </Metadata>
  <Installation>
    <InstallationTarget Id="Microsoft.VisualStudio.Code"/>
  </Installation>
  <Dependencies/>
  <Assets>
    <Asset Type="Microsoft.VisualStudio.Code.Manifest" Path="extension/package.json" Addressable="true" />{ICON_ASSET}{README_ASSET}{LICENSE_ASSET}
  </Assets>
</PackageManifest>
"""

# Strip workspace dependencies from packaged package.json since esbuild bundles everything
packaged_pkg = dict(pkg)
packaged_pkg.pop("dependencies", None)
packaged_pkg.pop("devDependencies", None)

required_files = [
    ("dist/extension.js", os.path.join(EXT_DIR, "dist", "extension.js")),
    ("dist/daemon.js", os.path.join(EXT_DIR, "dist", "daemon.js")),
]
if ICON_REL:
    required_files.append((ICON_REL, os.path.join(EXT_DIR, *ICON_REL.split("/"))))

optional_files = [
    ("dist/cdp-prompt-input.js", os.path.join(EXT_DIR, "dist", "cdp-prompt-input.js")),
    ("dist/cdp-prompt-input.js.map", os.path.join(EXT_DIR, "dist", "cdp-prompt-input.js.map")),
    ("dist/cdp-approval-ui.js", os.path.join(EXT_DIR, "dist", "cdp-approval-ui.js")),
    ("dist/cdp-approval-ui.js.map", os.path.join(EXT_DIR, "dist", "cdp-approval-ui.js.map")),
    ("dist/cdp-model-selector.js", os.path.join(EXT_DIR, "dist", "cdp-model-selector.js")),
    ("dist/cdp-model-selector.js.map", os.path.join(EXT_DIR, "dist", "cdp-model-selector.js.map")),
    ("dist/cdp-slash-commands.js", os.path.join(EXT_DIR, "dist", "cdp-slash-commands.js")),
    ("dist/cdp-slash-commands.js.map", os.path.join(EXT_DIR, "dist", "cdp-slash-commands.js.map")),
    ("dist/cdp-sidebar-projects.js", os.path.join(EXT_DIR, "dist", "cdp-sidebar-projects.js")),
    ("dist/cdp-sidebar-projects.js.map", os.path.join(EXT_DIR, "dist", "cdp-sidebar-projects.js.map")),
    ("dist/cdp-conversation-undo.js", os.path.join(EXT_DIR, "dist", "cdp-conversation-undo.js")),
    ("dist/cdp-conversation-undo.js.map", os.path.join(EXT_DIR, "dist", "cdp-conversation-undo.js.map")),
    ("dist/extension.js.map", os.path.join(EXT_DIR, "dist", "extension.js.map")),
    ("dist/daemon.js.map", os.path.join(EXT_DIR, "dist", "daemon.js.map")),
]

for rel, abs_path in required_files:
    if not os.path.exists(abs_path):
        raise FileNotFoundError(f"Missing build artifact: {abs_path}. Run `npm run build` first.")

def format_packaged_readme(raw_md: str) -> str:
    return (
        raw_md.replace('src="example/', f'src="{REPO_RAW_BASE}/example/')
        .replace("](README.zh-TW.md)", f"]({REPO_BLOB_BASE}/README.zh-TW.md)")
        .replace("](README.zh-CN.md)", f"]({REPO_BLOB_BASE}/README.zh-CN.md)")
        .replace("](LICENSE)", f"]({REPO_BLOB_BASE}/LICENSE)")
    )


with zipfile.ZipFile(OUT_VSIX, "w", zipfile.ZIP_DEFLATED) as zf:
    zf.writestr("[Content_Types].xml", CONTENT_TYPES)
    zf.writestr("extension.vsixmanifest", VSIX_MANIFEST)
    zf.writestr("extension/package.json", json.dumps(packaged_pkg, indent=2))
    if HAS_README:
        with open(README_PATH, "r", encoding="utf-8") as f:
            zf.writestr("extension/README.md", format_packaged_readme(f.read()))
    if HAS_LICENSE:
        zf.write(LICENSE_PATH, "extension/LICENSE")
    for nls_path in sorted(glob.glob(os.path.join(EXT_DIR, "package.nls*.json"))):
        zf.write(nls_path, f"extension/{os.path.basename(nls_path)}")
    for rel, abs_path in required_files:
        zf.write(abs_path, f"extension/{rel}")
    for rel, abs_path in optional_files:
        if os.path.exists(abs_path):
            zf.write(abs_path, f"extension/{rel}")

print(f"Built VSIX: {OUT_VSIX}")
