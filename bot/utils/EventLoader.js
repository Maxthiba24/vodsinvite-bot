const fs = require('fs');
const path = require('path');

class EventLoader {
    constructor(bot) {
        this.bot = bot;
    }

    load() {
        const eventsPath = path.join(__dirname, '../events');
        const eventFiles = fs.readdirSync(eventsPath).filter(file => file.endsWith('.js'));

        for (const file of eventFiles) {
            const event = require(path.join(eventsPath, file));
            const eventName = file.split('.')[0];
            
            if (event.once) {
                this.bot.client.once(event.name || eventName, (...args) => event.execute(...args, this.bot));
            } else {
                this.bot.client.on(event.name || eventName, (...args) => event.execute(...args, this.bot));
            }
        }
        
        this.bot.logger.info(`${eventFiles.length} événements chargés`);
    }
}

module.exports = EventLoader;
