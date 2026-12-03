const log4js = require('log4js');
const logger = log4js.getLogger('SprocketDatasetParser');
const { logLevel } = require('../config.json');
logger.level = logLevel;

const path = require('node:path');

class SprocketDatasetParser {
	constructor(remoteManager) {
		this._playersUrl = 'https://sprocket-public-datasets.nyc3.cdn.digitaloceanspaces.com/datasets/players.csv';
		this._membersUrl = 'https://sprocket-public-datasets.nyc3.cdn.digitaloceanspaces.com/datasets/members.csv';
		const localDir = process.env.MLE_WARDEN_DATA_DIR;
		if (localDir) {
			this._playersUrl = path.join(localDir, 'players.csv');
			this._membersUrl = path.join(localDir, 'members.csv');
		}
		logger.debug(
			`Initialized SprocketDatasetParser with players URL: ${this._playersUrl} and members URL: ${this._membersUrl}`,
		);
		this._remoteManager = remoteManager;
		this._logger = remoteManager._logger;
		this._cacheTtlMs = 60 * 60 * 1000;
		this._cache = new Map();
		this._inFlight = new Map();
		this._franchiseList = [
			'Aviators',
			'Bears',
			'Blizzard',
			'Bulls',
			'Comets',
			'Demolition',
			'Dodgers',
			'Ducks',
			'Eclipse',
			'Elite',
			'Express',
			'Flames',
			'Foxes',
			'Hawks',
			'Hive',
			'Hurricanes',
			'Jets',
			'Knights',
			'Lightning',
			'Outlaws',
			'Pandas',
			'Pirates',
			'Puffins',
			'Rhinos',
			'Sabres',
			'Shadow',
			'Sharks',
			'Spartans',
			'Spectre',
			'Tyrants',
			'Wizards',
			'Wolves',
		];
	}

	_isExpired(entry) {
		if (!entry) return true;
		return Date.now() - entry.fetchedAt > this._cacheTtlMs;
	}

	_getCacheKey(url) {
		return url;
	}

	async _fetchAndCache(url) {
		const key = this._getCacheKey(url);
		if (this._inFlight.has(key)) {
			return this._inFlight.get(key);
		}
		const p = (async () => {
			try {
				const csvContent = await this._remoteManager.fetch(url);

				const rawLines = csvContent
					.split(/\r?\n/)
					.map((l) => l.trim())
					.filter((l) => l.length);

				// Strip enclosing quotes from a whole line or value: "abc" -> abc
				const unquote = (s) => s.replace(/^"(.*)"$/, '$1').trim();

				// If each entire line is wrapped in quotes, remove them first
				const lines = rawLines.map((line) => unquote(line));

				const headerLine = lines[0];
				const headers = headerLine.split(',').map((h) => unquote(h).trim());

				const data = lines.slice(1).map((line) => {
					const values = line.split(',').map((v) => unquote(v).trim());
					const entry = {};
					headers.forEach((header, index) => {
						entry[header] = values[index] ?? '';
					});
					return entry;
				});

				this._cache.set(key, { data, fetchedAt: Date.now() });
				return data;
			} catch (error) {
				logger.error(`There was an error parsing CSV from URL \`${url}\`\n\`\`\`\n${error}\n\`\`\``);
				throw error;
			} finally {
				this._inFlight.delete(key);
			}
		})();
		this._inFlight.set(key, p);
		return p;
	}

	async parseCsv(url) {
		const key = this._getCacheKey(url);
		const cached = this._cache.get(key);
		if (!this._isExpired(cached)) {
			return cached.data;
		}
		return this._fetchAndCache(url);
	}

	clearCache() {
		this._cache.clear();
	}

	async getPlayersData() {
		return this.parseCsv(this._playersUrl);
	}

	async getMembersData() {
		return this.parseCsv(this._membersUrl);
	}

	async getPlayerNameByDiscordId(discordId) {
		const playersData = await this.getPlayersData();
		const player = playersData.find((p) => p.discord_id === discordId);
		return player ? player.name : null;
	}

	async getPlayerFranchisesByDiscordId(discordId) {
		const playersData = await this.getPlayersData();
		// Player can be in multiple games with different franchises
		// This will return a list of player objects
		const players = playersData.filter((p) => p.discord_id === discordId);
		logger.debug(`Found ${players.length} player entries for Discord ID ${discordId}: `, players);
		// Only return franchise if in known list
		// We don't want "FMs" from FA, RFA, PEND, etc
		// Return an array of franchises the player is in, mapped to the game
		return players.length
			? players
					.map((p) => (this._franchiseList.includes(p.franchise) ? [p.franchise, p.game_title] : null))
					.filter(Boolean)
			: [];
	}

	async getFranchiseLeadersByFranchiseAndGame(franchise, gameTitle) {
		const playersData = await this.getPlayersData();
		// Get all managers (FMs and GMs) for the given franchise
		const manager = playersData.filter(
			(p) =>
				p.franchise === franchise &&
				p.game_title === gameTitle &&
				(p['Franchise Staff Position'] === 'Franchise Manager' || p['Franchise Staff Position'] === 'General Manager'),
		);
		// Return the Discord IDs of the managers for the given franchise and game title combination
		return manager.length ? manager.map((m) => m.discord_id) : [];
	}

	async getPlayerManagersByDiscordId(playerDiscordId) {
		const managers = [];
		// Get the list of franchises the player is in along with the game titles
		const franchises = await this.getPlayerFranchisesByDiscordId(playerDiscordId);
		// Iterate over each franchise and game title combination
		for (const [franchise, gameTitle] of franchises) {
			// Get the FMs and GMs for the current franchise and game title combination
			const managerIds = await this.getFranchiseLeadersByFranchiseAndGame(franchise, gameTitle);
			for (const managerDiscordId of managerIds) {
				if (managerDiscordId) {
					// Add the manager's Discord ID to the list of managers for the player
					managers.push(managerDiscordId);
				}
			}
		}
		// Remove duplicate manager Discord IDs
		const uniqueManagers = [...new Set(managers)];
		return uniqueManagers;
	}
}

module.exports = {
	SprocketDatasetParser,
};
