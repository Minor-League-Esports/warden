const log4js = require('log4js');
const logger = log4js.getLogger('onReportReplyModalSubmit');
const { logLevel, opsGuild } = require('../../../config.json');
const { MessageFlags } = require('discord.js');
logger.level = logLevel;
const { generateReportReplyConfirmationButtons } = require('../../../util/builders/ButtonFunctions');

async function handleReportReplyModalSubmit(interaction) {
	// Force usage of staff server
	if (interaction.guild.id != opsGuild) {
		await interaction.reply({
			content: 'This can only be run from the MLE Staff server',
			flags: MessageFlags.Ephemeral,
		});
		return;
	}
	const modalId = interaction.customId;

	await interaction.deferReply();

	const [, dbId] = modalId.split(':');
	const report = await globalThis.databaseManager.getReportById(dbId);
	const reply = interaction.fields.getTextInputValue('reply').trim();

	// Generate a confirmation embed, adding the reply to the "report reason"
	report.addReasonDetails(`**(MLE Moderation)**: ${reply}`);
	const embed = await report.generatePrivateEmbed();
	await interaction.editReply({
		content: 'A reply has been proposed. Confirming will send a message to the reporter',
		embeds: [embed],
		components: generateReportReplyConfirmationButtons(dbId),
	});
}

module.exports = {
	handleReportReplyModalSubmit,
};
