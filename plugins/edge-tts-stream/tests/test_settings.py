import sys
from unittest import TestCase
from unittest.mock import Mock, patch

from fastapi import HTTPException
from pydantic import ValidationError

with patch.dict(
    sys.modules,
    {
        "hermes_cli.config": Mock(),
        "hermes_cli.managed_scope": Mock(),
        "hermes_cli.plugins_state": Mock(),
    },
):
    import edge_settings as api


class SettingsTests(TestCase):
    def test_locked_change_rejects_the_whole_form(self) -> None:
        state = api.State(settings=api.Settings(), locked=["voice"])
        with (
            patch.object(api, "read", return_value=state),
            patch.object(api, "save_plugin_setting") as write,
        ):
            with self.assertRaises(HTTPException) as caught:
                _ = api.save(api.Settings(voice="en-IE-EmilyNeural", volume="-25%"))
            self.assertEqual(caught.exception.status_code, 403)
            write.assert_not_called()

    def test_only_changed_fields_are_written(self) -> None:
        state = api.State(settings=api.Settings(), locked=["voice"])
        with (
            patch.object(api, "read", return_value=state),
            patch.object(api, "save_plugin_setting") as write,
        ):
            _ = api.save(api.Settings(volume="-25%"))
            write.assert_called_once_with("edge-tts-stream", ("volume",), "-25%")

    def test_invalid_parameters(self) -> None:
        for invalid in (
            {"pitch": "+15%"},
            {"volume": "30%"},
            {"rate": "110%"},
            {"output_format": "exe"},
        ):
            with self.assertRaises(ValidationError):
                _ = api.Settings.model_validate(invalid)
