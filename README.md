<p align="center"><img src="immagini/logo.svg" width="96" alt=""></p>

<h1 align="center">MoveMyBox</h1>

<p align="center"><b>English</b> | <a href="README.it.md">Italiano</a></p>

Copies a whole VPS to your PC, encrypted, and puts it back identical on another one: right away, to switch machine, or months later, to stop paying for it and pick it up again.

For now it supports Contabo VPSs running Ubuntu, with the boot and disk layout Contabo installs. Before trusting it with a server, read [what has not been tested yet](#not-tested-yet).

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="immagini/inizio-scuro.png">
    <img src="immagini/inizio-chiaro.png" width="640" alt="The MoveMyBox window: date of the last copy, scheduled copies, where the copies are and how many to keep">
  </picture>
</p>

The window is in English and Italian, and follows the language of Windows or of the browser. Commands, their messages and the “Technical details” are in English. The screenshots use made-up data.

**Download:** [MoveMyBox for Windows](https://github.com/TheCorpsDev/movemybox/releases/latest/download/MoveMyBox-setup.exe) or [the commands only](https://github.com/TheCorpsDev/movemybox/releases/latest/download/movemybox-cli.tar.gz).

## How it works

1. **Save** (`save`). Copies every file while the server is running. Then it stops the services, copies only what changed in the meantime and starts them again: sites are down for a few minutes and databases are consistent.
2. **Restore** (`restore`). Rewrites the disk of a new VPS booted in rescue mode. It keeps the network of the new machine; everything else is the copy.
3. **Start** (`start`). After a restore the services stay off, so that two servers never send notifications or run jobs at the same time. One command starts them.
4. **Verify** (`verify`). Compares packages, services, containers, images, volumes, rows of every table and site responses with the original.

The copies are [restic](https://restic.net) repositories. **The key cannot be recovered: keep it in your password manager.** It is in `~/.config/movemybox/key` (up to 0.3.1 it had an Italian name: the Windows program moves it by itself, the terminal version when you run `./install.sh`, and the key stays the same); a copy contains every password of the server, and without the key it never opens again.

## Two ways to use it

| | Windows program | Commands only |
| --- | --- | --- |
| For | Those who want a window that guides and explains | Those who live in a terminal |
| Install with | `MoveMyBox-setup.exe` | `./install.sh` |
| Needs | Windows with WSL and Ubuntu: if missing, the program helps installing them | Ubuntu, also outside Windows |

The engine is the same, and copies, key and tools are shared.

- The installer works per user, with no administrator rights. It has no Windows certificate, so SmartScreen may warn: "More info", then "Run anyway".
- The program looks for new versions on GitHub and installs them only when you press the button. It accepts only files signed with the project key, and sends no other data anywhere.
- While a job is running the PC does not go to sleep. If the program is killed while the services are off, the server starts them again by itself.

## Main commands

```bash
./movemybox setup                         # once: downloads the tools and creates the key
./movemybox save vps                      # full copy; stops the services for a few minutes at the end
./movemybox move-copies 'D:\VPS copies'   # moves the copies to another folder, then re-reads them all
./movemybox keep 5                        # keep the last five copies (default: all)
./movemybox restore NEW_IP                # rewrites a new VPS that is in rescue mode
./movemybox start vps                     # starts the services on the restored VPS
./movemybox verify vps                    # compares it with the copy
```

`vps` is a name in `~/.ssh/config` or `user@address`. `./movemybox` alone prints the full list. The Italian command names used up to version 0.2.0 still work.

## Scheduled copies

<p align="center"><img src="immagini/programmate.png" width="640" alt="Scheduled copies: machine, day, time and what to do if the PC is off"></p>

Off by default. At the chosen time, if the PC is on, the copy starts by itself in a minimised window. It never wakes the PC.

The first time, the server asks for the `sudo` password to allow **one single command** without it. That command lives in a folder owned by root and accepts only the tunnel to your PC and only the key of whoever gave the permission. The password is not saved. `authorize vps --remove` takes the permission away and leaves nothing behind.

## Guided move

<p align="center"><img src="immagini/trasloco.png" width="640" alt="Guided move: the steps already done, the current one and those left"></p>

The window tells you what to do, does what it can, checks, and goes on to the next step. You can close it and come back later. It covers moving to a new VPS, pausing one (last copy, then cancel it) and picking it up again.

In the final copy the services of the old server **stay off**, even after a reboot, so that nobody writes there any more. This happens only if the copy, read back in full, is good: if anything fails or the PC disappears, the server starts them again by itself within minutes. It does not touch your domains: it shows where they point.

## Safeguards

- A restore refuses to start if the machine is not in rescue mode, if it has the address of the original VPS, or if that same VPS is already on the disk. It shows the disk and asks you to type the address before erasing anything.
- During a copy the server can add copies but not delete them, and it does not keep the key.
- A copy is marked good only after it has been read back in full. A restore uses only good copies and re-reads every file it writes.
- If the PC disappears while the services are off, the server starts them again in about 30 seconds. If the script gets stuck too, a timer set beforehand does it within 22 minutes.

As a rough guide, for a server with about a million files and 30 GB in use: half an hour for the first copy with the services running, less than 3 minutes of downtime for the final copy, about ten minutes to restore on the local network.

**A copy is a snapshot: what your apps write afterwards is not in it.** Do not cancel the old VPS until the verification matches, and keep a second copy off your PC.

## Not tested yet

- **A real Contabo VPS as the destination.** Copies come from a real one, and that copy has been restored, started and verified in a virtual machine. The Rescue System of a second real VPS, its boot mode and its disk controller have not been tried.
- A Windows PC without WSL: the program notices and offers to install it, but that installation has never been done from there.

## Building and tests

`programma/compila.sh` builds both editions into `dist/` (from WSL, with Rust, Build Tools and Node on Windows). The tests in `laboratorio/` run against fake VPSs in virtual machines and need Docker with `/dev/kvm`. The details are in the [Italian README](README.it.md#banco-di-prova).

## License

[MIT](LICENSE). It uses [restic](https://restic.net) and [rest-server](https://github.com/restic/rest-server) for the copies, [Tauri](https://tauri.app) for the window and the [Onest](interfaccia/pagina/onest-licenza.txt) typeface. It is not a Contabo product and has no connection with Contabo.
