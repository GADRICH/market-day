"""The card shown when a Strefia link is shared, for example on WhatsApp."""

import re


def _meta(html, name):
    return re.search(rf'<meta property="{name}" content="([^"]*)"', html).group(1)


def test_shared_link_has_a_picture_that_loads(client):
    html = client.get("/").get_data(as_text=True)
    image = _meta(html, "og:image")
    assert image.startswith("http")
    response = client.get(image)
    assert response.status_code == 200
    assert response.mimetype == "image/jpeg"
    assert len(response.data) < 300_000
    assert _meta(html, "og:title") == "Strefia: the street market game"


def test_page_titles_name_strefia_once(client):
    for path in ("/", "/auth/login"):
        html = client.get(path).get_data(as_text=True)
        title = re.search(r"<title>(.*?)</title>", html, re.S).group(1)
        assert title.count("Strefia") == 1
