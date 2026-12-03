const log4js = require('log4js');
const logger = log4js.getLogger('onClaimCaseButtonClick');
const { logLevel, opsGuild } = require('../../../config.json');
const { MessageFlags } = require('discord.js');
logger.level = logLevel;

const { assignCase } = require('../../../util/message/CaseMessageFunctions');

async function handleClaimCaseButtonClick(interaction) {
	// Force usage of staff server
	if (interaction.guild.id != opsGuild) {
		await interaction.reply({
			content: 'This can only be run from the MLE Staff server',
			flags: MessageFlags.Ephemeral,
		});
		return;
	}
	const buttonId = interaction.customId;
	const [, dbId] = buttonId.split(':');
	await interaction.deferReply();
	const user = await globalThis.userUtility.fetchDatabaseUser(interaction.user.id);
	const fullCase = await globalThis.databaseManager.getCaseById(dbId);
	await assignCase(fullCase, user);
	await interaction.editReply({ content: `Case #${dbId} has been claimed by <@${user.getDiscordId()}>.` });
}

module.exports = {
	handleClaimCaseButtonClick,
};
