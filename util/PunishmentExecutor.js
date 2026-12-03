const log4js = require('log4js');
const logger = log4js.getLogger('PunishmentExecutor');
const { logLevel, guildList, leagueOpsRoleId } = require('../config.json');
logger.level = logLevel;

const { EmbedBuilder, PermissionFlagsBits } = require('discord.js');

class PunishmentExecutor {
	constructor(discordClient, caseLogger) {
		this._discordClient = discordClient;
		this._caseLogger = caseLogger;
	}

	async execute(dbUserId, warnCreatorId, punishmentExecutorId, proposalEmbed, action, caseId = null) {
		logger.debug(dbUserId, warnCreatorId, punishmentExecutorId, proposalEmbed, action, caseId);
		const parsedEmbed = this.parseProposedEmbed(proposalEmbed);
		try {
			// Create the warning in the database
			const warning = await globalThis.databaseManager.createWarning(
				dbUserId,
				warnCreatorId,
				parsedEmbed.rulesBroken,
				parsedEmbed.violatingContent,
				parsedEmbed.pointsAdded,
				parsedEmbed.moderatorNotes,
				new Date().toISOString(),
				caseId,
			);

			logger.debug(`Created warning with ID: ${warning.getWarningId()} for user ID: ${dbUserId}`);
			const punishments = [];
			// createPunishment's return value has no joined user data, so hydrate it manually for embed rendering
			const subjectUser = await globalThis.databaseManager.getUserByIdentifier(dbUserId, 'db');
			const executorUser = await globalThis.databaseManager.getUserByIdentifier(punishmentExecutorId, 'db');
			// For each punishment in the action string, create the punishment and link it to the warning
			for (const pun of action.split(';')) {
				const [type, durationStr] = pun.split('=');
				if (type === 'warning') continue;
				// Create the punishment in the database
				const punishment = await globalThis.databaseManager.createPunishment(
					dbUserId,
					punishmentExecutorId,
					type,
					durationStr ? Number.parseInt(durationStr, 10) : null,
					caseId,
					warning.getWarningId(),
				);
				punishment.setSubject(subjectUser);
				punishment.setModerator(executorUser);
				logger.debug(
					`Created punishment with ID: ${punishment.getPunishmentId()} of type: ${type} for user ID: ${dbUserId}`,
				);
				punishments.push(punishment);
			}

			// Now we can execute the warning
			// Can't do it earlier because the warning needs to have a record of the punishments linked to it
			try {
				const newWarning = await globalThis.databaseManager.getWarnings(dbUserId, 1);
				await this.executeWarn(newWarning[0]);
			} catch (warnError) {
				logger.error(`Error sending warning to user ID ${parsedEmbed.userDiscordId}: ${warnError}`);
			}

			// Now execute all punishments
			const caughtErrors = [];
			for (const punishment of punishments) {
				if (punishment.getType() === 'suspension') {
					await globalThis.leagueOpsChannel.send(
						[
							`<@&${leagueOpsRoleId}> MLE Moderation has issued a suspension.`,
							`User ${subjectUser.getUserName()} (Discord ID ${subjectUser.getDiscordId()}, MLE ID ${subjectUser.getMleId()}) has been suspended for ${punishment.getDuration()} week(s).`,
							'This suspension should go into effect the Monday following this notice.',
						].join('\n'),
					);

					// Warden can't execute suspensions yet
					continue;
				}
				try {
					await this.executePunishment(punishment);
				} catch (punishmentError) {
					logger.error(
						`Error executing punishment ID ${punishment.getPunishmentId()} for user ID ${dbUserId}: ${punishmentError}`,
					);
					caughtErrors.push(punishmentError);
				}
			}
			if (caughtErrors.length > 0) {
				throw new Error(
					`Encountered errors while executing punishments: ${caughtErrors.map((e) => e.message).join('; ')}`,
				);
			}
		} catch (error) {
			logger.error(`Error executing punishment for user ID ${dbUserId}: ${error}`);
			throw error;
		}
	}

	async executeWarn(warning) {
		const userDiscordId = warning.getSubject().getDiscordId();
		const userName = warning.getSubject().getUserName();
		try {
			const user = await this._discordClient.users.fetch(userDiscordId);
			const userEmbed = warning.generateUserEmbed();
			await user.send({ embeds: [userEmbed] });
			const managerEmbed = EmbedBuilder.from(userEmbed)
				.setTitle(`MLE Moderation Notice`)
				.setDescription(
					`This is to notify you that your franchise member, ${userName}, has been issued a warning by MLE Moderation.`,
				);
			const playerFranchise = await globalThis.sprocketDatasetParser.getPlayerFranchisesByDiscordId(userDiscordId);
			logger.debug(playerFranchise);
			const playerManagers = await globalThis.sprocketDatasetParser.getPlayerManagersByDiscordId(userDiscordId);
			logger.debug(playerManagers);
			const managerNames = [];
			for (const managerId of playerManagers) {
				const managerName = managerId
					? await globalThis.sprocketDatasetParser.getPlayerNameByDiscordId(managerId)
					: 'N/A';

				if (managerId) {
					const managerUser = await this._discordClient.users.fetch(managerId);

					try {
						await managerUser.send({ embeds: [managerEmbed] });
						managerNames.push(managerName);
					} catch (managerError) {
						logger.warn(`Error sending warning to manager ${managerName} (${managerId}): ${managerError}`);
					}
				}
			}
			// Log the managers notified
			if (managerNames.length) {
				await globalThis.caseLogger.logWarn(warning, true, managerNames.join(', '));
			} else {
				await globalThis.caseLogger.logWarn(warning, true, 'N/A');
			}
		} catch (error) {
			// Send failed
			// Log it
			if (error.code === 50007) {
				await globalThis.caseLogger.logWarn(warning, 'Blocked', 'N/A');
				throw new Error(`Failed to send warning to ${userName}\nUser has DMs disabled or the bot is blocked`);
			} else {
				logger.error(error);
				await globalThis.caseLogger.logWarn(warning, 'Error', 'N/A');
				await globalThis.discordLogger.logMessage(`Error messaging ${userName}!\n\`\`\`\n${error}\n\`\`\``);
				throw new Error(`Failed to send warning to ${userName}, reason unknown`);
			}
		}
	}

	async executePunishment(punishment) {
		const punishmentId = punishment.getPunishmentId();
		const punishmentType = punishment.getType();
		const punishmentDuration = punishment.getDuration();
		const userDiscordId = punishment.getSubject().getDiscordId();
		const userName = punishment.getSubject().getUserName();
		const servers = new Map();
		let successCount = 0;

		// Do the punishment in discord across all guilds
		// Promise.all to do them all concurrently
		await Promise.all(
			guildList.map(async (guildId) => {
				const guild = this._discordClient.guilds.cache.get(guildId);
				// Try to get server
				if (guild === undefined) {
					servers.set(guildId, 'Error getting server');
				} else {
					// Check for permission
					if (punishmentType === 'mute' || punishmentType === 'unmute') {
						if (!guild.members.me.permissions.has(PermissionFlagsBits.ModerateMembers)) {
							servers.set(guild.name, 'No permission');
							return;
						}
					} else if (punishmentType === 'ban' || punishmentType === 'unban') {
						if (!guild.members.me.permissions.has(PermissionFlagsBits.BanMembers)) {
							servers.set(guild.name, 'No permission');
							return;
						}
					} else if (punishmentType === 'kick') {
						if (!guild.members.me.permissions.has(PermissionFlagsBits.KickMembers)) {
							servers.set(guild.name, 'No permission');
							return;
						}
					}

					// Punishments where the member is already in the server
					if (punishmentType === 'mute' || punishmentType === 'unmute' || punishmentType === 'kick') {
						try {
							// Try to get member
							const member = await guild.members.fetch(userDiscordId);

							try {
								// Try to timeout member
								if (punishmentType === 'mute') {
									await member.timeout(
										punishmentDuration * 24 * 60 * 60 * 1000,
										`Warden Punishment ID: ${punishmentId}`,
									);
								} else if (punishmentType === 'unmute') {
									await member.timeout(1, `Warden Punishment ID: ${punishmentId}`);
								} else {
									await member.kick(`Warden Punishment ID: ${punishmentId}`);
								}
								servers.set(guild.name, 'Success');
								successCount++;
							} catch (error) {
								logger.error(error);
								// Failed to timeout member
								servers.set(guild.name, 'Error');

								await globalThis.discordLogger.logMessage(
									`Error punishing ${userName} in ${guild.name}!\n\`\`\`\n${error}\n\`\`\``,
								);
							}
						} catch (error) {
							// Failed to get member
							if (error.code === 10007) {
								servers.set(guild.name, 'Not in server');
							} else {
								logger.error(error);
								servers.set(guild.name, 'Error getting member');
								await globalThis.discordLogger.logMessage(
									`Error fetching member ${userDiscordId} in ${guild.name}!\n\`\`\`\n${error}\n\`\`\``,
								);
							}
						}
					} else if (punishmentType === 'ban' || punishmentType === 'unban') {
						// Punishments where the member may not be in the server
						try {
							if (punishmentType === 'ban') {
								await guild.members.ban(userDiscordId, { reason: `Warden Punishment ID: ${punishmentId}` });
							} else if (punishmentType === 'unban') {
								await guild.members.unban(userDiscordId, { reason: `Warden Punishment ID: ${punishmentId}` });
							}
							servers.set(guild.name, 'Success');
							successCount++;
						} catch (error) {
							if (punishmentType === 'unban' && error.code === 10026) {
								servers.set(guild.name, 'Not banned');
								successCount++;
							} else {
								logger.error(error);
								servers.set(guild.name, 'Error banning/unbanning member');
								await globalThis.discordLogger.logMessage(
									`Error banning/unbanning ${userName} in ${guild.name}!\n\`\`\`\n${error}\n\`\`\``,
								);
							}
						}
					} else {
						servers.set(guild.name, 'Unknown punishment type');
					}
				}
			}),
		);

		logger.debug(`Execution results for ${userDiscordId}: ${JSON.stringify(Array.from(servers.entries()))}`);

		// Check if it succeeded in any servers
		if (successCount === 0) {
			throw new Error('Failed to punish user in any MLE servers');
		} else {
			// If it succeeded, send a notice to user
			try {
				const user = await this._discordClient.users.fetch(userDiscordId);
				await user.send({ embeds: [punishment.generateUserEmbed()] });
				await globalThis.caseLogger.logPunishment(punishment, 'True', servers);
			} catch (error) {
				// Send failed
				// Log it
				if (error.code === 50007) {
					await globalThis.caseLogger.logPunishment(punishment, 'Blocked', servers);
				} else if (error.code === 50278) {
					await globalThis.caseLogger.logPunishment(punishment, 'No mutual servers', servers);
				} else {
					logger.error(error);
					await globalThis.caseLogger.logPunishment(punishment, 'Error', servers);
					await globalThis.discordLogger.logMessage(`Error messaging ${userName}!\n\`\`\`\n${error}\n\`\`\``);
				}
			}
		}
	}

	parseProposedEmbed(proposalEmbed) {
		const userName = proposalEmbed.title.split(' ')[0];
		const userDiscordId = proposalEmbed.footer.text.split('ID: ')[1];
		const mleIdField = proposalEmbed.fields.find((field) => field.name === 'MLE ID');
		const mleId = mleIdField ? mleIdField.value : 'N/A';
		const onProbationField = proposalEmbed.fields.find((field) => field.name === 'On Probation');
		const onProbation = onProbationField ? onProbationField.value : 'Unknown';
		const rulesBrokenField = proposalEmbed.fields.find((field) => field.name === 'Rule(s) Broken');
		const rulesBroken = rulesBrokenField ? rulesBrokenField.value : 'Not specified';
		const violatingContentField = proposalEmbed.fields.find((field) => field.name === 'Violating Content');
		const violatingContent = violatingContentField ? violatingContentField.value : 'Not specified';
		const pointsAddedField = proposalEmbed.fields.find((field) => field.name === 'Points Added');
		const pointsAdded = pointsAddedField ? parseInt(pointsAddedField.value, 10) : 0;
		const totalPointsField = proposalEmbed.fields.find((field) => field.name === 'New Points Total');
		const totalPoints = totalPointsField ? parseInt(totalPointsField.value, 10) : 0;
		const moderatorNotesField = proposalEmbed.fields.find((field) => field.name === 'Moderator Notes');
		const moderatorNotes = moderatorNotesField ? moderatorNotesField.value : 'None';
		return {
			userName,
			userDiscordId,
			mleId,
			onProbation,
			rulesBroken,
			violatingContent,
			pointsAdded,
			totalPoints,
			moderatorNotes,
		};
	}
}

module.exports = { PunishmentExecutor };
