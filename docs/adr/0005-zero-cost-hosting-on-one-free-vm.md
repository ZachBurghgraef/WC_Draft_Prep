# $0 hosting: Vercel Hobby plus one free VM

This is an unfunded project for 12 to 30 people, so hosting must cost nothing. The site runs on Vercel Hobby; the **Battle Server**, Python API and worker share one Oracle Cloud Always Free VM under Docker Compose; Postgres is Neon's free plan; heavy occasional jobs run on GitHub Actions. We run and patch the VM ourselves, and deploys happen only between league **Battles** because every deploy drops live ones.

## Considered Options

- Railway: simple, but has reports of dropping long-lived WebSockets mid-battle.
- Fly.io (about $12 to $20 a month): the paid upgrade path if the league outgrows the free VM.
- Hetzner VPS (about $7 a month): the fallback if Oracle's free capacity is unavailable or reclaimed.
- Vercel only: functions stop after 5 minutes and can't host a long-lived stateful Showdown process.
