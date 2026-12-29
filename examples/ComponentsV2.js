'use strict';

const {
  Client,
  ContainerComponent,
  SectionComponent,
  TextDisplayComponent,
  FileComponent,
  ThumbnailComponent,
  MediaGalleryComponent,
  SeparatorComponent,
  CollapsibleComponent,
  OverflowMenuComponent,
  MenuActionItemComponent,
  LabelComponent,
  FileUploadComponent,
  RadioGroupComponent,
  CheckboxGroupComponent,
  CheckboxComponent,
  ColorPickerComponent,
} = require('../src/index');

const client = new Client();

/**
 * Recursively inspect Components V2 trees on an incoming message (`IS_COMPONENTS_V2`).
 * @param {Array} components
 * @param {number} [depth=0]
 */
function inspectComponents(components = [], depth = 0) {
  const indent = '  '.repeat(depth);
  for (const component of components) {
    if (component instanceof ContainerComponent) {
      console.log(`${indent}Container (accentColor=${component.accentColor}, spoiler=${component.spoiler})`);
      inspectComponents(component.components, depth + 1);
    } else if (component instanceof SectionComponent) {
      console.log(`${indent}Section`);
      inspectComponents(component.components, depth + 1);
      if (component.accessory instanceof ThumbnailComponent) {
        console.log(`${indent}  Thumbnail: ${component.accessory.media?.url}`);
      } else if (component.accessory) {
        inspectComponents([component.accessory], depth + 1);
      }
    } else if (component instanceof TextDisplayComponent) {
      console.log(`${indent}TextDisplay: ${component.content}`);
    } else if (component instanceof FileComponent) {
      console.log(`${indent}File: ${component.file?.url} (spoiler=${component.spoiler})`);
    } else if (component instanceof ThumbnailComponent) {
      console.log(`${indent}Thumbnail: ${component.media?.url}`);
    } else if (component instanceof MediaGalleryComponent) {
      console.log(`${indent}MediaGallery (${component.items.length} item(s))`);
    } else if (component instanceof SeparatorComponent) {
      console.log(`${indent}Separator (divider=${component.divider}, spacing=${component.spacing})`);
    } else if (component instanceof CollapsibleComponent) {
      console.log(`${indent}Collapsible (${component.items.length} item(s))`);
      for (const item of component.items) {
        console.log(`${indent}  Item: ${item.label} (expanded=${item.expanded})`);
        inspectComponents(item.components, depth + 2);
      }
    } else if (component instanceof OverflowMenuComponent) {
      console.log(`${indent}OverflowMenu (${component.groups.length} group(s))`);
      for (const group of component.groups) {
        if (group.label) console.log(`${indent}  Group: ${group.label}`);
        inspectComponents(group.components, depth + 2);
      }
    } else if (component instanceof MenuActionItemComponent) {
      console.log(`${indent}MenuActionItem: ${component.label} (customId=${component.customId ?? component.url})`);
    } else if (component?.components) {
      inspectComponents(component.components, depth + 1);
    }
  }
}

client.on('ready', async () => {
  console.log(`${client.user.username} is ready!`);

  // Example: Trigger a slash command that responds with a Modal V2
  const channel = client.channels.cache.get('channel_id');
  if (!channel) return;

  const response = await channel.sendSlash('bot_id', 'feedback');
  if (response.isMessage) {
    inspectComponents(response.components);
    return;
  }

  // Modal V2: iterate LabelComponent wrappers and set values on inner components
  for (const topLevel of response.components) {
    if (topLevel instanceof TextDisplayComponent) {
      console.log('Modal text:', topLevel.content);
      continue;
    }

    if (!(topLevel instanceof LabelComponent)) continue;
    const inner = topLevel.component;

    if (inner instanceof FileUploadComponent) {
      // Array of attachment IDs already uploaded in the modal context
      inner.setValues(['attachment_id_1']);
    } else if (inner instanceof RadioGroupComponent) {
      inner.setValue(inner.options[0]?.value);
    } else if (inner instanceof CheckboxGroupComponent) {
      inner.setValues(inner.options.slice(0, 2).map(o => o.value));
    } else if (inner instanceof CheckboxComponent) {
      inner.setValue(true);
    } else if (inner instanceof ColorPickerComponent) {
      inner.setValue(0x5865f2);
    } else if (typeof inner?.setValue === 'function') {
      inner.setValue('Example text input');
    }
  }

  await response.reply();
  console.log('Modal V2 submitted!');
});

client.on('messageCreate', message => {
  if (message.components?.length) {
    inspectComponents(message.components);
  }
});

client.login('token');
