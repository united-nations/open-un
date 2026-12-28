"""Reader-facing groups of the DAC purpose codes used by IATI and OECD data."""
from __future__ import annotations

# First match on the longest prefix wins. Every DAC 5-digit code must resolve.
SECTOR_GROUPS = {
    "education": ("Education", ("11",)),
    "health": ("Health and population", ("12", "13")),
    "water": ("Water and sanitation", ("14",)),
    "governance": ("Governance, rights and civil society", ("151",)),
    "peace": ("Conflict, peace and security", ("152",)),
    "social": ("Social protection and other social services", ("16",)),
    "economy": ("Infrastructure, business and trade", ("21", "22", "23", "24", "25", "32", "33")),
    "agriculture": ("Agriculture, forestry and fishing", ("31",)),
    "environment": ("Environment", ("41",)),
    "emergency": ("Emergency response", ("72",)),
    "recovery": ("Reconstruction and disaster preparedness", ("73", "74")),
    "food": ("Development food assistance", ("52",)),
    "multisector": ("Multisector", ("43",)),
    "other": ("Other or not specified", ("51", "53", "60", "91", "92", "93", "99")),
}
_PREFIXES = {prefix: key for key, (_, prefixes) in SECTOR_GROUPS.items() for prefix in prefixes}


def sector_group(code: str) -> str:
    """Group of a DAC 5-digit purpose code or 3-digit category."""
    for length in (3, 2):
        if code[:length] in _PREFIXES:
            return _PREFIXES[code[:length]]
    raise ValueError(f"DAC sector code without a group: {code!r}")


def sector_labels() -> dict[str, str]:
    return {key: label for key, (label, _) in SECTOR_GROUPS.items()}
