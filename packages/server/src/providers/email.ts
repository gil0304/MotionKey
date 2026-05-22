export type EmailMessage = {
  to: string;
  subject: string;
  html: string;
  text: string;
};

export interface EmailProvider {
  send(msg: EmailMessage): Promise<void>;
}

export class ConsoleEmailProvider implements EmailProvider {
  constructor(private readonly from: string = "MotionKey <noreply@motionkey.dev>") {}
  async send(msg: EmailMessage): Promise<void> {
    console.log("\n========== EMAIL (console transport) ==========");
    console.log("From:    ", this.from);
    console.log("To:      ", msg.to);
    console.log("Subject: ", msg.subject);
    console.log("---- text ----");
    console.log(msg.text);
    console.log("===============================================\n");
  }
}
