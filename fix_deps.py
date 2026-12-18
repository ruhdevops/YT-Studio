import json
from pathlib import Path

with Path("package.json").open() as f:
    pkg = json.load(f)

# Ensure required dependencies are present in package.json
if "dependencies" not in pkg:
    pkg["dependencies"] = {}

pkg["dependencies"]["trigger-circleci-pipeline"] = "^1.12.1"
pkg["dependencies"]["@circleci/circleci-config-sdk"] = "^0.8.0"

with Path("package.json").open("w") as f:
    json.dump(pkg, f, indent=2)
    f.write("\n")
