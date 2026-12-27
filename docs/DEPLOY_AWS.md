# Move Strefia to AWS

Strefia will run on the **same server and database server as the DeployDiary blog**, at
**https://strefia.deploydiary.com**. You don't pay for a second server.

```
Visitor ──HTTPS──> CloudFront (new, for Strefia) ──HTTP──> your EC2 server
                                                            └─ Nginx reads the address:
                                                               ├─ strefia.deploydiary.com → Strefia (port 8001)
                                                               └─ anything else           → the blog (port 8000)
                                                            Both use the RDS server, each with its own database.
```

| Piece | What it does here |
|---|---|
| **EC2** | The computer that runs both apps. |
| **RDS** | The PostgreSQL server. Strefia gets its own database and its own login on it, so the two apps can't read each other's data. |
| **CloudFront** | The front door. It gives visitors HTTPS and passes their requests to EC2. |
| **ACM** | Gives you the free certificate behind the padlock. |
| **Route 53** | Points the name `strefia` at CloudFront. |

Do the steps in order. The old site on Render keeps working until step 6.

## Step 1: Install Strefia on the server

EC2 → **Instances** → select `deploydiary-api` → **Connect** → **Session Manager** → **Connect**. Then run these one at a time:

```bash
sudo dnf install -y git
sudo git clone https://github.com/GADRICH/market-day.git /opt/strefia
sudo bash /opt/strefia/deploy/aws/setup.sh
```

The last command takes a few minutes. It adds spare memory, installs what Strefia needs, creates its database and
login on RDS, and starts it. It ends with **"Deployed. Strefia is running."** The blog keeps running.

Strefia's password and secret key are made on the server and kept in `/etc/strefia/app.env`, which only the
administrator can read. You never have to type or copy them.

## Step 2: Copy the accounts and games from Render

Do this **before anyone signs up on the new site**, at a time when no class is playing. Games finished on the old
site after the copy are not moved.

1. Render → your database (`market-day-db`) → **Connect** → **External** → copy the **External Database URL**.
   It contains a password, so don't share it.
2. In the server window:
   ```bash
   sudo /opt/strefia/deploy/aws/manage.sh python deploy/aws/copy_data.py
   ```
3. Paste the address and press Enter. Nothing shows while you paste.

It only reads from Render. It copies everything or nothing, and stops if the new database already has accounts.
Everyone keeps the same email and password, and you stay an admin.

## Step 3: Get a certificate

1. Open **Certificate Manager** and change the region (top right) to **US East (N. Virginia) us-east-1**.
   CloudFront only reads certificates from there.
2. **Request** → **Request a public certificate** → **Next**.
3. Domain name: `strefia.deploydiary.com`. Keep **DNS validation** → **Request**.
4. Open the certificate → **Create records in Route 53** → **Create records**.
5. Wait until the status is **Issued**. This is usually a few minutes.

## Step 4: Create the CloudFront distribution

First, copy the server's address: CloudFront → the **blog's** distribution → **Origins** → the origin that starts with `ec2-`.

Then **CloudFront** → **Create distribution**. The screens change now and then, so match the names below.

| Setting | Choose | Why |
|---|---|---|
| Plan | **Free** | An account can have three free plans, and the blog uses one. |
| Name | `strefia` | |
| Domain | `strefia.deploydiary.com` | If it doesn't ask, add it afterwards under **General → Settings → Alternate domain names**. |
| Certificate | the one from step 3 | |
| Origin type | **Other**, then paste the `ec2-…` address | |
| Origin protocol | **HTTP only**, port **80** | The server speaks HTTP to CloudFront, as it does for the blog. |
| Default root object | leave empty | |

When it exists, open **Behaviors** → select **Default (\*)** → **Edit** and check these four. They matter:

| Setting | Must be | Why |
|---|---|---|
| Viewer protocol policy | **Redirect HTTP to HTTPS** | |
| Allowed HTTP methods | **GET, HEAD, OPTIONS, PUT, POST, PATCH, DELETE** | Logging in and saving a game use POST. |
| Cache policy | **CachingDisabled** | Pages are personal. A cached page could show one student's games to another. |
| Origin request policy | **AllViewer** | It passes on the address the visitor typed. The blog uses *AllViewerExceptHostHeader*. With that one here, visitors would get the blog's 404 page. |

Wait until **Last modified** shows a date, then open the distribution's own address (`https://d….cloudfront.net`).
You should see Strefia's home page.

## Step 5: Connect strefia.deploydiary.com

Route 53 → **Hosted zones** → `deploydiary.com` → **Create record**:

- **Record name:** `strefia`
- **Record type:** **A**, and turn on **Alias**
- **Route traffic to:** Alias to CloudFront distribution → choose the Strefia one
- **Create records**

Do it once more with type **AAAA**, for visitors on IPv6. If CloudFront already made these records, skip this step.

Open **https://strefia.deploydiary.com**, log in, play one day and check your class page. Also open
https://deploydiary.com to see that the blog still works.

## Step 6: Close the old site

After about a week without problems, open the `market-day` service in Render → **Settings** → **Suspend**.
Render's free database expires 30 days after it was made, so finish step 2 before then.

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
| "404 Not Found nginx" at the new address | CloudFront isn't passing on the Host | Step 4: Origin request policy must be **AllViewer** |
| 403 when logging in or signing up | POST isn't allowed | Step 4: Allowed HTTP methods |
| 502 | Strefia isn't running | `sudo journalctl -u strefia -n 50 --no-pager` |
| 504 | CloudFront can't reach the server | The origin must be **HTTP only**, port 80, with the `ec2-…` address |
| Certificate warning | The domain or certificate isn't on the distribution | **General → Settings**: add both |

## Good to know

- The blog and Strefia share one small server. If a lot of classes play at once and it gets slow, move the server up
  one size (EC2 → stop → **Change instance type** → `t3.small`). That costs more each month and affects both sites.
- RDS backs up both databases every day.
