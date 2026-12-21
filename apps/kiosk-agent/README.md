# PrintQ kiosk agent

Runs on the Raspberry Pi connected to the printer. It:

- reports the printer's health every 15 seconds (ready, out of paper, jam, offline), which the kiosk screen, the
  customer page and the owner dashboard all show;
- asks the server for the next paid job only while the printer is ready, so jobs wait safely in the queue when it is not;
- prints through CUPS with the customer's options (copies, colour, both sides, page range);
- follows the CUPS job sheet by sheet, waits up to 15 minutes for a paper refill or jam fix, and reports the result.
  The server refunds any sheets that were not printed.

Only one job is handed to a kiosk at a time, oldest first. If the Pi loses power mid-job, the server puts the job back
in the queue if it never reached the printer, or marks it failed (and visible to the owner) if it might have printed.

## Install on a Raspberry Pi

1. Set up the printer in CUPS (`http://<pi>:631`) and print a test page.
2. In the owner dashboard, go to **Kiosks**, add the kiosk, and copy the three `PRINTQ_` lines it shows.
3. On the Pi:

   ```bash
   git clone https://github.com/sahit-sai/xerox-software.git
   cd xerox-software/apps/kiosk-agent
   sudo ./install.sh
   sudo nano /etc/printq/agent.env   # paste the three lines
   sudo systemctl restart printq-agent
   journalctl -u printq-agent -f
   ```

4. Open `https://<your-site>/screen/<KIOSK CODE>` full screen on the kiosk monitor, for example with
   `chromium-browser --kiosk https://<your-site>/screen/<CODE>`.

## Try it without a printer

```bash
pip install requests
PRINTQ_MOCK_PRINTER=1 PRINTQ_URL=http://localhost:3000 PRINTQ_KIOSK_CODE=DEMO01 PRINTQ_DEVICE_KEY=... python agent.py
```

`PRINTQ_MOCK_FAIL_AT=2` makes the fake printer jam after two sheets, to see refunds work.
