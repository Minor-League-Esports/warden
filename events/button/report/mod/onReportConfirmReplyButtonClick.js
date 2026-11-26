const log4js = require('log4js');
const logger = log4js.getLogger('onReportConfirmReplyButtonClick');
const { logLevel, opsGuild } = require('../../../../config.json');
const { MessageFlags } = require('discord.js');
logger.level = logLevel;

const { replyToReport } = require('../../../../util/message/ReportMessageFunctions');

async function handleReportConfirmReplyButtonClick(interaction) {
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

	// Get the embed from the interaction message
	const embed = interaction.message.embeds[0];
	// Find the field containing the report reason in the embed
	const reasonContent = embed.fields.find((field) => field.name === 'Report Reason')?.value;
	const moderationMarker = '**(MLE Moderation)**: ';
	const latestModerationIndex = reasonContent.lastIndexOf(moderationMarker);
	const latestModerationText = reasonContent.slice(latestModerationIndex + moderationMarker.length);
	logger.debug(`Latest moderation text: ${latestModerationText}`);
	await replyToReport(dbId, latestModerationText);
	await interaction.editReply({
		content: `Updated report #${dbId} with the latest moderation reply.`,
	});
	await interaction.message.edit({
		content: `Updated report #${dbId} with the latest moderation reply.`,
		components: [],
	});
}

module.exports = {
	handleReportConfirmReplyButtonClick,
};
