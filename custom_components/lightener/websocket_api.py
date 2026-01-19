"""Websocket API for Lightener configuration card."""

import logging
from typing import Any

import voluptuous as vol
from homeassistant.components import websocket_api
from homeassistant.const import CONF_BRIGHTNESS, CONF_ENTITIES
from homeassistant.core import HomeAssistant, callback

from .const import DOMAIN

_LOGGER = logging.getLogger(__name__)


def async_setup_websocket_api(hass: HomeAssistant) -> None:
    """Set up the Lightener websocket API."""
    websocket_api.async_register_command(hass, ws_get_config)
    websocket_api.async_register_command(hass, ws_update_config)


@websocket_api.websocket_command(
    {
        vol.Required("type"): "lightener/get_config",
        vol.Required("entry_id"): str,
    }
)
@callback
def ws_get_config(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Get Lightener configuration for a config entry."""
    entry_id = msg["entry_id"]
    
    entry = hass.config_entries.async_get_entry(entry_id)
    
    if entry is None or entry.domain != DOMAIN:
        connection.send_error(
            msg["id"], "not_found", f"Config entry {entry_id} not found"
        )
        return
    
    connection.send_result(
        msg["id"],
        {
            "entry_id": entry_id,
            "friendly_name": entry.data.get("friendly_name", ""),
            "entities": entry.data.get(CONF_ENTITIES, {}),
        },
    )


@websocket_api.websocket_command(
    {
        vol.Required("type"): "lightener/update_config",
        vol.Required("entry_id"): str,
        vol.Required("entities"): dict,
    }
)
@websocket_api.async_response
async def ws_update_config(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Update Lightener configuration for a config entry."""
    entry_id = msg["entry_id"]
    new_entities = msg["entities"]
    
    entry = hass.config_entries.async_get_entry(entry_id)
    
    if entry is None or entry.domain != DOMAIN:
        connection.send_error(
            msg["id"], "not_found", f"Config entry {entry_id} not found"
        )
        return
    
    # Build new data
    new_data = dict(entry.data)
    new_data[CONF_ENTITIES] = {}
    
    for entity_id, entity_config in new_entities.items():
        brightness = entity_config.get(CONF_BRIGHTNESS, {})
        # Convert to string keys for consistency
        brightness_str = {str(k): str(v) for k, v in brightness.items()}
        new_data[CONF_ENTITIES][entity_id] = {CONF_BRIGHTNESS: brightness_str}
    
    # Update the config entry
    hass.config_entries.async_update_entry(entry, data=new_data)
    
    # Reload the entry to apply changes
    await hass.config_entries.async_reload(entry_id)
    
    _LOGGER.info("Lightener config updated for entry %s", entry_id)
    
    connection.send_result(msg["id"], {"success": True})
