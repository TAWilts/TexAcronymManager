"""Exercise the same isolated WebView startup check as the packaged application."""

from tacroman.web_app import main


if __name__ == "__main__":
    main(["--smoke-test"])
