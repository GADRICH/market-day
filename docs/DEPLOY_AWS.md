# Move Strefia to AWS

Strefia will run on the **same server and database server as the DeployDiary blog**, at
**https://strefia.deploydiary.com**. You don't pay for a second server.

```
Visitor ──HTTPS──> CloudFront (new, for Strefia) ──HTTPS──> your EC2 server
                                                            └─ Nginx reads the address:
                                                               ├─ strefia.deploydiary.com → Strefia (port 8001)
                                                               └─ anything else           → the blog (port 8000)
                                                            Both use the RDS server, each with its own database.
```

| Piece | What it does here |
|---|---|
| **EC2** | The computer that runs both apps. |
| **RDS** | The PostgreSQL server. Strefia gets its own database and its own login on it, so the two apps can't read each other's data. |
| **CloudFront** | The front door. It gives visitors HTTPS and passes their requests to EC2, encrypted. |
| **ACM** | Gives CloudFront the free certificate behind the padlock. |
| **Let's Encrypt** | Gives your server its own free certificate, so passwords stay encrypted all the way. |
| **Route 53** | Points the name `strefia` at CloudFront. |

Strefia starts fresh here: no accounts or games are copied from Render, where every account was a test.

Do the steps in order. The site on Render isn't touched until step 7.

## Step 1: Install Strefia on the server

EC2 → **Instances** → select `deploydiary-api` → **Connect** → **Session Manager** → **Connect**. Then run these one at a time:

```bash
sudo dnf install -y git
sudo git clone https://github.com/GADRICH/strefia.git /opt/strefia
sudo bash /opt/strefia/deploy/aws/setup.sh
```

The last command takes a few minutes. It adds spare memory, installs what Strefia needs, creates its database and
login on RDS, and starts it. It ends with **"Deployed. Strefia is running."** The blog keeps running.

Strefia's password and secret key are made on the server and kept in `/etc/strefia/app.env`, which only the
administrator can read. You never have to type or copy them.

## Step 2: Get a certificate for CloudFront

1. Open **Certificate Manager** and change the region (top right) to **US East (N. Virginia) us-east-1**.
   CloudFront only reads certificates from there.
2. **Request** → **Request a public certificate** → **Next**.
3. Domain name: `strefia.deploydiary.com`. Keep **DNS validation** → **Request**.
4. Open the certificate → **Create records in Route 53** → **Create records**.
5. Wait until the status is **Issued**. This is usually a few minutes.

## Step 3: Create the CloudFront distribution

First, copy the server's address: CloudFront → the **blog's** distribution → **Origins** → the origin that starts with `ec2-`.

Then **CloudFront** → **Create distribution**. The screens change now and then, so match the names below.

| Setting | Choose | Why |
|---|---|---|
| Plan | **Free** | An account can have three free plans, and the blog uses one. |
| Name | `strefia` | |
| Domain | `strefia.deploydiary.com` | If it doesn't ask, add it afterwards under **General → Settings → Alternate domain names**. |
| Certificate | the one from step 2 | |
| Origin type | **Other**, then paste the `ec2-…` address | |
| Origin protocol | **HTTP only**, port **80** | Only until step 5. The server doesn't serve the game over HTTP, so no password can travel this way. |
| Default root object | leave empty | |

When it exists, open **Behaviors** → select **Default (\*)** → **Edit** and check these four. They matter:

| Setting | Must be | Why |
|---|---|---|
| Viewer protocol policy | **Redirect HTTP to HTTPS** | |
| Allowed HTTP methods | **GET, HEAD, OPTIONS, PUT, POST, PATCH, DELETE** | Logging in and saving a game use POST. |
| Cache policy | **CachingDisabled** | Pages are personal. A cached page could show one student's games to another. |
| Origin request policy | **AllViewer** | It passes on the address the visitor typed. The blog uses *AllViewerExceptHostHeader*. With that one here, visitors would get the blog's 404 page. |

Wait until **Last modified** shows a date. The game doesn't open yet.

## Step 4: Connect strefia.deploydiary.com

Route 53 → **Hosted zones** → `deploydiary.com` → **Create record**:

- **Record name:** `strefia`
- **Record type:** **A**, and turn on **Alias**
- **Route traffic to:** Alias to CloudFront distribution → choose the Strefia one
- **Create records**

Do it once more with type **AAAA**, for visitors on IPv6. If CloudFront already made these records, skip this step.

The game still doesn't open: the browser says there are too many redirects. Step 5 fixes that.

## Step 5: Encrypt the way to your server

Without this step, passwords would travel unencrypted between CloudFront and your server.

**1. Get the server's certificate.** In the Session Manager window, run:

```bash
sudo /opt/strefia/deploy/aws/https.sh
```

It ends with **"Encrypted."** If it can't get a certificate, wait ten minutes for the new address to spread, then
run it again. The certificate is free and renews itself.

**2. Open port 443, for CloudFront only.** EC2 → **Security Groups** → **Create security group**:

| Setting | Choose |
|---|---|
| Name | `strefia-https` |
| VPC | the same one as the server (shown on the instance's page) |
| Inbound rule | Type **HTTPS**, Source **Custom** → `com.amazonaws.global.cloudfront.origin-facing` |

Then **Instances** → `deploydiary-api` → **Actions** → **Security** → **Change security groups** → add `strefia-https`
→ **Save**. Keep the groups that are already there, because the blog needs them.

It has to be a new group: CloudFront's list counts as 55 rules, and a group holds 60 unless AWS raised your limit.

**3. Switch CloudFront to HTTPS.** CloudFront → the Strefia distribution → **Origins** → select the `ec2-…` one →
**Edit** → Protocol **HTTPS only**, port **443**, minimum SSL protocol **TLSv1.2** → **Save**. Wait until
**Last modified** shows a date.

## Step 6: Make your account and check

1. Open **https://strefia.deploydiary.com** and sign up with a new account.
2. Make it an admin, with your own email address:
   ```bash
   sudo /opt/strefia/deploy/aws/manage.sh flask user set-role you@example.com admin
   ```
3. Finish a game and check that it shows in your history.
4. Open https://deploydiary.com to see that the blog still works.

## Step 7: Close the old site

When you are happy with the new one, open the `market-day` service in Render → **Settings** → **Suspend**. Its accounts
were only tests, so nothing needs saving. You can delete the service and its database whenever you like.

## Everyday commands

Render updated the site by itself after each merge. On AWS you run one command, in the Session Manager window:

| To do this | Run |
|---|---|
| Put the newest version live | `sudo /opt/strefia/deploy/aws/deploy.sh` |
| See if it's running | `systemctl status strefia` |
| Read the latest messages | `sudo journalctl -u strefia -n 50 --no-pager` |
| Restart it | `sudo systemctl restart strefia` |
| Make someone an admin | `sudo /opt/strefia/deploy/aws/manage.sh flask user set-role you@example.com admin` |

## If something is wrong

| You see | Likely reason | Fix |
|---|---|---|
| "Too many redirects" | CloudFront still uses HTTP to reach the server | Step 5, part 3 |
| "404 Not Found nginx" at the new address | CloudFront isn't passing on the Host | Step 3: Origin request policy must be **AllViewer** |
| 403 when logging in or signing up | POST isn't allowed | Step 3: Allowed HTTP methods |
| 502 "Bad Gateway nginx" | Strefia isn't running | `sudo journalctl -u strefia -n 50 --no-pager` |
| 502 from CloudFront | CloudFront doesn't accept the server's certificate | Check it with `sudo /opt/certbot/bin/certbot certificates`. Origin request policy must be **AllViewer** |
| 504 | CloudFront can't reach the server | Step 5, part 2: port 443 must be open to CloudFront |
| Certificate warning | The domain or certificate isn't on the distribution | **General → Settings**: add both |

## Good to know

- The blog and Strefia share one small server. If a lot of classes play at once and it gets slow, move the server up
  one size (EC2 → stop → **Change instance type** → `t3.small`). That costs more each month and affects both sites.
- RDS backs up both databases if automatic backups are on. Check it once: RDS → your database → **Maintenance & backups**.
- The server's certificate lasts about three months. The server checks twice a day and renews it in time. To see the
  next check: `systemctl list-timers strefia-cert.timer`.
