require('dotenv').config();
const {
  Client,
  GatewayIntentBits,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelType,
  PermissionsBitField,
  EmbedBuilder,
  SlashCommandBuilder,
  REST,
  Routes,
} = require('discord.js');

const TICKET_CONFIG = {
  panelTitle: 'فتح تذكرة | Tickets',
  panelDescription:
    'Need help or ready to place an order? Open a ticket below and our team will assist you as soon as possible. Please make sure to read the server rules, and include all relevant details so we can help you quickly.',
  panelImage:
    'https://cdn.discordapp.com/attachments/1344304491670929410/1578725149832904734/image-Photoroom_1.png?ex=6b153ddf&is=6b13ec5f&hm=1d81bb3048cd82d69133d82dbb7e173d8acd7202a0af280720c911b37d1783b0&',
  panelColor: '#2563eb',
  buttonLabel: 'Open Ticket',

  ownerRoleId: '1578216276055040060',
  ownerUserId: '857663295069880331',

  welcomeTitle: 'Ticket Created',
  welcomeImage: '',
  welcomeColor: '#2ecc71',
};

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
  ],
});

client.once('ready', async () => {
  console.log(`Logged in as ${client.user.tag}`);

  const commands = [
    new SlashCommandBuilder()
      .setName('ticket-panel')
      .setDescription('Send the ticket creation panel'),

    new SlashCommandBuilder()
      .setName('send-msg')
      .setDescription('Send an embed message to a channel or a user DM')
      .addStringOption((opt) =>
        opt.setName('message').setDescription('The message text').setRequired(true)
      )
      .addAttachmentOption((opt) =>
        opt.setName('image').setDescription('Optional image to attach to the embed')
      )
      .addChannelOption((opt) =>
        opt.setName('channel').setDescription('Target channel')
      )
      .addUserOption((opt) =>
        opt.setName('user').setDescription('Target user for DM')
      ),
  ].map((cmd) => cmd.toJSON());

  const rest = new REST({ version: '10' }).setToken(process.env.DISCORD_TOKEN);

  try {
    await rest.put(Routes.applicationCommands(client.user.id), { body: commands });
    console.log('Slash commands registered successfully.');
  } catch (error) {
    console.error('Error registering commands:', error);
  }
});

client.on('interactionCreate', async (interaction) => {
  if (interaction.isChatInputCommand()) {
    if (interaction.commandName === 'ticket-panel') {
      const embed = new EmbedBuilder()
        .setTitle(TICKET_CONFIG.panelTitle)
        .setDescription(TICKET_CONFIG.panelDescription)
        .setColor(TICKET_CONFIG.panelColor);

      if (TICKET_CONFIG.panelImage && TICKET_CONFIG.panelImage.trim() !== '') {
        embed.setImage(TICKET_CONFIG.panelImage.trim());
      }

      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId('open_ticket')
          .setLabel(TICKET_CONFIG.buttonLabel)
          .setStyle(ButtonStyle.Primary)
      );

      await interaction.reply({ embeds: [embed], components: [row] });
    }

    if (interaction.commandName === 'send-msg') {
      const text = interaction.options.getString('message');
      const imageAttachment = interaction.options.getAttachment('image');
      const targetChannel = interaction.options.getChannel('channel');
      const targetUser = interaction.options.getUser('user');

      await interaction.deferReply({ ephemeral: true });

      const embed = new EmbedBuilder()
        .setDescription(text)
        .setColor('#5865F2')
        .setTimestamp();

      if (imageAttachment) {
        if (
          imageAttachment.contentType &&
          !imageAttachment.contentType.startsWith('image/')
        ) {
          return interaction.editReply('Please upload a valid image file.');
        }
        embed.setImage(imageAttachment.url);
      }

      try {
        if (targetUser) {
          await targetUser.send({ embeds: [embed] });
          await interaction.editReply('Direct message sent successfully.');
        } else if (targetChannel) {
          await targetChannel.send({ embeds: [embed] });
          await interaction.editReply(`Message sent to ${targetChannel}.`);
        } else {
          await interaction.channel.send({ embeds: [embed] });
          await interaction.editReply('Message sent to this channel.');
        }
      } catch (err) {
        await interaction.editReply(
          'Failed to send message. The user may have DMs disabled or the bot lacks permissions.'
        );
      }
    }
  }

  if (interaction.isButton()) {
    if (interaction.customId === 'open_ticket') {
      const cleanUsername = interaction.user.username
        .toLowerCase()
        .replace(/[^a-z0-9]/g, '');

      const existingChannel = interaction.guild.channels.cache.find(
        (c) => c.name === `ticket-${cleanUsername || interaction.user.id}`
      );

      if (existingChannel) {
        return interaction.reply({
          content: `You already have an open ticket: ${existingChannel}`,
          ephemeral: true,
        });
      }

      const channel = await interaction.guild.channels.create({
        name: `ticket-${cleanUsername || interaction.user.id}`,
        type: ChannelType.GuildText,
        parent: process.env.TICKET_CATEGORY_ID || null,
        permissionOverwrites: [
          {
            id: interaction.guild.id,
            deny: [PermissionsBitField.Flags.ViewChannel],
          },
          {
            id: interaction.user.id,
            allow: [
              PermissionsBitField.Flags.ViewChannel,
              PermissionsBitField.Flags.SendMessages,
              PermissionsBitField.Flags.ReadMessageHistory,
            ],
          },
          ...(TICKET_CONFIG.ownerRoleId
            ? [
                {
                  id: TICKET_CONFIG.ownerRoleId,
                  allow: [
                    PermissionsBitField.Flags.ViewChannel,
                    PermissionsBitField.Flags.SendMessages,
                    PermissionsBitField.Flags.ReadMessageHistory,
                  ],
                },
              ]
            : []),
          ...(process.env.STAFF_ROLE_ID
            ? [
                {
                  id: process.env.STAFF_ROLE_ID,
                  allow: [
                    PermissionsBitField.Flags.ViewChannel,
                    PermissionsBitField.Flags.SendMessages,
                    PermissionsBitField.Flags.ReadMessageHistory,
                  ],
                },
              ]
            : []),
        ],
      });

      const ownerRoleMention = TICKET_CONFIG.ownerRoleId
        ? ` <@&${TICKET_CONFIG.ownerRoleId}>`
        : '';

      const welcomeEmbed = new EmbedBuilder()
        .setTitle(TICKET_CONFIG.welcomeTitle)
        .setDescription(
          `Welcome ${interaction.user}, please describe your request or issue and our team will assist you shortly.`
        )
        .setColor(TICKET_CONFIG.welcomeColor);

      if (TICKET_CONFIG.welcomeImage && TICKET_CONFIG.welcomeImage.trim() !== '') {
        welcomeEmbed.setImage(TICKET_CONFIG.welcomeImage.trim());
      }

      const closeRow = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId('close_ticket')
          .setLabel('Close Ticket')
          .setStyle(ButtonStyle.Danger)
      );

      await channel.send({
        content: `${interaction.user}${ownerRoleMention}`,
        embeds: [welcomeEmbed],
        components: [closeRow],
      });

      await interaction.reply({
        content: `Your ticket has been created: ${channel}`,
        ephemeral: true,
      });
    }

    if (interaction.customId === 'close_ticket') {
      if (
        !TICKET_CONFIG.ownerUserId ||
        TICKET_CONFIG.ownerUserId === 'YOUR_USER_ID_HERE'
      ) {
        return interaction.reply({
          content: 'Owner User ID is not configured yet.',
          ephemeral: true,
        });
      }

      if (interaction.user.id !== TICKET_CONFIG.ownerUserId) {
        return interaction.reply({
          content: 'Only the server owner can close this ticket.',
          ephemeral: true,
        });
      }

      await interaction.reply({ content: 'Closing ticket in 3 seconds...' });
      setTimeout(async () => {
        await interaction.channel.delete().catch(() => {});
      }, 3000);
    }
  }
});

client.login(process.env.DISCORD_TOKEN);