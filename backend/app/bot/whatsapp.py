import requests
import os
from dotenv import load_dotenv

load_dotenv()

ACCESS_TOKEN = os.getenv("WHATSAPP_ACCESS_TOKEN")
PHONE_NUMBER_ID = os.getenv("WHATSAPP_PHONE_NUMBER_ID")

def send_whatsapp_image(to: str, image_url: str):
    access_token = os.getenv("WHATSAPP_ACCESS_TOKEN") or ACCESS_TOKEN
    phone_number_id = os.getenv("WHATSAPP_PHONE_NUMBER_ID") or PHONE_NUMBER_ID

    if not access_token or not phone_number_id or not to:
        print("WhatsApp notification skipped: WHATSAPP_ACCESS_TOKEN, WHATSAPP_PHONE_NUMBER_ID, or recipient not configured")
        return

    url = f"https://graph.facebook.com/v19.0/{phone_number_id}/messages"

    headers = {
        "Authorization": f"Bearer {access_token}",
        "Content-Type": "application/json",
    }

    payload = {
        "messaging_product": "whatsapp",
        "to": to,
        "type": "template",
        "template": {
            "name": "daily_wallpaper",
            "language": {
                "code": "en_US"
            },
            "components": [
                {
                    "type": "header",
                    "parameters": [
                        {
                            "type": "image",
                            "image": {
                                "link": image_url
                            }
                        }
                    ]
                }
            ]
        }
    }
     
    r = requests.post(url, headers=headers, json=payload)

    print(r.status_code)
    print(r.text)