# Security Policy

## Supported Versions

LaTeXic is still before version 1.0. Security fixes go into the newest release only, so please update before you report a problem.

| Version | Supported          |
| ------- | ------------------ |
| 0.4.x   | :white_check_mark: |
| < 0.4   | :x:                |

## Reporting a Vulnerability

Please do not open a public issue for a security problem.

Report it privately in one of these ways:

- On GitHub: open the **Security** tab of this repository and choose **Report a vulnerability**.
- By email: latexic@dipchakraborty.dev

Please include:

- the version of LaTeXic and your operating system
- which part is affected: desktop app, web version, command line, engine, SDK or an extension
- the steps to reproduce it, with a small example project if you can
- what an attacker could do with it

Remove private text, API keys and unpublished manuscripts from anything you send.

## What Happens Next

- You get a first answer within 7 days.
- While we work on it, you get an update at least every 14 days.
- **If the report is accepted,** we prepare a fix, release it and publish a security advisory. We name you in it if you want.
- **If the report is declined,** we tell you why.

Please give us time to release a fix before you publish the details.

## What to Report

Examples of problems we want to hear about:

- a document or project that runs programs or reads files outside its folder without the user's permission
- an extension that gets around its permissions, or reads the keys of another extension
- API keys or project contents that are stored or sent in an unsafe way
- a website that can control LaTeXic on the user's computer

Please report problems in other software, such as Tectonic, Typst, TeX Live, Biber or Electron, to those projects. If LaTeXic uses them in an unsafe way, or ships a version with a known vulnerability, report that to us.

Problems in an extension made by someone else go to its author. If the extension can break out of its limits, tell us too.
