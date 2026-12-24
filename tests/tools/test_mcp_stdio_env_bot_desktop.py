"""Stdio MCP launch env: a server opted in with ``bot_desktop: true`` gets the running Bot Desktop's
DISPLAY/XAUTHORITY, so a browser it opens shows on the Bot Screen; other servers never do, and the
server config's own env still wins."""

from unittest.mock import patch

PARENT = {"PATH": "/usr/bin:/bin", "DISPLAY": ":0"}
SCREEN = {"DISPLAY": ":20", "XAUTHORITY": "/run/bot/Xauthority", "DBUS_SESSION_BUS_ADDRESS": "unix:path=/run/bot/bus"}


def _launch_env(config, published):
    from tools.mcp_tool_transport import _stdio_launch

    with patch.dict("os.environ", PARENT, clear=True), \
            patch("tools.bot_desktop.runtime.published_env", return_value=published):
        _, env, _ = _stdio_launch({"command": "node", **config})
    return env


def test_opted_in_server_gets_the_bot_screen():
    env = _launch_env({"bot_desktop": True}, SCREEN)
    assert {k: env[k] for k in SCREEN} == SCREEN


def test_other_servers_get_no_display_at_all():
    env = _launch_env({}, SCREEN)
    assert "DISPLAY" not in env and "XAUTHORITY" not in env


def test_opted_in_without_a_running_screen_gets_no_display():
    assert "DISPLAY" not in _launch_env({"bot_desktop": True}, {})


def test_server_config_env_overrides_the_bot_screen():
    assert _launch_env({"bot_desktop": True, "env": {"DISPLAY": ":99"}}, SCREEN)["DISPLAY"] == ":99"
