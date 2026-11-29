"""Measure first opens in an agent-owned signed-in bb browse tab. Each source is a full thread URL."""
import argparse
import json
from pathlib import Path
import subprocess
import tempfile

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--pair", nargs=2, action="append", required=True, metavar=("SOURCE_URL", "DESTINATION_BOT"))
parser.add_argument("--rounds", type=int, default=5)
args = parser.parse_args()
template = Path(__file__).with_name("chat-open-browser.js").read_text()
for index in range(args.rounds):
    for source, destination in args.pair[index % len(args.pair):] + args.pair[:index % len(args.pair)]:
        script = template.replace("__ROUTE__", json.dumps(source)).replace("__DESTINATION__", json.dumps(destination))
        with tempfile.NamedTemporaryFile(mode="w", suffix=".js") as job:
            job.write(script)
            job.flush()
            run = subprocess.run(["bb", "browse", "run", "--file", job.name], capture_output=True, text=True)
        record = {"round": index + 1, "source": source.rsplit("/", 1)[-1], "destination": destination}
        if run.returncode:
            record["error"] = (run.stderr or run.stdout).strip()[-500:]
        else:
            record.update(json.loads(run.stdout))
        print(json.dumps(record), flush=True)
