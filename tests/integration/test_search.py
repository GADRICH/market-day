"""What Google and other search engines read."""

import json
import re
from xml.etree import ElementTree


def _html(client, path):
    return client.get(path).get_data(as_text=True)


def test_robots_allows_the_site_and_names_the_sitemap(client):
    response = client.get("/robots.txt")
    assert response.mimetype == "text/plain"
    lines = response.get_data(as_text=True).splitlines()
    assert "Disallow: /" not in lines
    sitemap = next(line.split(" ", 1)[1] for line in lines if line.startswith("Sitemap: "))
    assert client.get(sitemap).status_code == 200


def test_sitemap_pages_open_and_name_themselves_as_canonical(client):
    root = ElementTree.fromstring(client.get("/sitemap.xml").data)
    urls = [loc.text for loc in root.iter("{http://www.sitemaps.org/schemas/sitemap/0.9}loc")]
    assert len(urls) == 6
    for url in urls:
        response = client.get(url)
        assert response.status_code == 200
        html = response.get_data(as_text=True)
        assert f'<link rel="canonical" href="{url}" />' in html
        assert "noindex" not in html


def test_canonical_drops_the_query(client):
    html = _html(client, "/auth/register?type=teacher")
    assert re.search(r'rel="canonical" href="[^"?]*/auth/register"', html)


def test_reset_password_stays_out_of_search(client):
    html = _html(client, "/auth/forgot-password")
    assert '<meta name="robots" content="noindex" />' in html
    assert "canonical" not in html


def test_missing_page_has_no_canonical(client):
    response = client.get("/no-such-page")
    assert response.status_code == 404
    assert 'rel="canonical"' not in response.get_data(as_text=True)


def test_home_page_describes_the_site_and_video(client):
    html = _html(client, "/")
    data = json.loads(re.search(r'<script type="application/ld\+json">(.*?)</script>', html, re.S).group(1))
    site, video = data["@graph"]
    assert site["name"] == "Strefia"
    assert client.get(video["contentUrl"]).status_code == 200
    assert client.get(video["thumbnailUrl"]).status_code == 200


def test_search_icon_loads(client):
    icon = re.search(r'type="image/png"\s+sizes="192x192"\s+href="([^"]*)"', _html(client, "/")).group(1)
    assert client.get(icon).mimetype == "image/png"


def test_lessons_have_their_own_title_and_description(client):
    home = _html(client, "/")
    seen = set()
    for slug in ("demand-and-supply", "inflation", "price-controls"):
        assert f'href="/lessons/{slug}"' in home
        html = _html(client, f"/lessons/{slug}")
        title = re.search(r"<title>(.*?)</title>", html, re.S).group(1)
        description = re.search(r'<meta name="description" content="([^"]*)"', html).group(1)
        heading = re.search(r"<h1>(.*?)</h1>", html).group(1)
        assert f'<meta property="og:title" content="{heading}"' in html
        assert title.count("Strefia") == 1
        assert len(description) <= 170
        seen |= {title, description}
        for picture in re.findall(r'(?:src|srcset)="(/static/img/[^"]*)"', html):
            assert client.get(picture).status_code == 200
    assert len(seen) == 6


def test_unknown_lesson_is_not_found(client):
    assert client.get("/lessons/no-such-lesson").status_code == 404
