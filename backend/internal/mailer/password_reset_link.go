package mailer

import (
	"bytes"
	"fmt"
	"html/template"
)

func (m *SMTPMailer) SendPasswordResetLinkEmail(toEmail, toName, resetURL, idioma string) error {
	var subject, greeting, intro, cta, expiry, ignore string
	switch idioma {
	case "ENG":
		subject = "Reset your Trainee password"
		greeting = "Hello, " + toName + "!"
		intro = "We received a request to reset your Trainee account password. Click the button below to choose a new password:"
		cta = "Reset Password"
		expiry = "This link expires in 30 minutes and can only be used once."
		ignore = "If you did not request this, you can safely ignore this email. Your password has not been changed."
	case "ESP":
		subject = "Restablece tu contraseña de Trainee"
		greeting = "¡Hola, " + toName + "!"
		intro = "Hemos recibido una solicitud para restablecer la contraseña de tu cuenta Trainee. Haz clic en el siguiente botón para elegir una nueva:"
		cta = "Restablecer Contraseña"
		expiry = "Este enlace caduca en 30 minutos y solo se puede usar una vez."
		ignore = "Si no lo has solicitado, puedes ignorar este correo. Tu contraseña no ha cambiado."
	default:
		subject = "Restableix la teva contrasenya de Trainee"
		greeting = "Hola, " + toName + "!"
		intro = "Hem rebut una sol·licitud per restablir la contrasenya del teu compte Trainee. Fes clic al botó següent per triar-ne una de nova:"
		cta = "Restablir Contrasenya"
		expiry = "Aquest enllaç caduca en 30 minuts i només es pot utilitzar una vegada."
		ignore = "Si no ho has sol·licitat, pots ignorar aquest correu. La teva contrasenya no ha canviat."
	}

	tmpl, err := template.New("password_reset_link").Parse(`<!DOCTYPE html>
<html>
<head><meta charset="utf-8"></head>
<body style="font-family: Arial, sans-serif; line-height: 1.6; color: #1e293b; background: #f8fafc; padding: 24px;">
  <div style="max-width: 560px; margin: 0 auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 28px;">
    <h2 style="margin-top: 0; color: #0f172a;">{{.Greeting}}</h2>
    <p>{{.Intro}}</p>
    <p style="text-align: center; margin: 28px 0;">
      <a href="{{.ResetURL}}" style="background: #ea580c; color: #ffffff; padding: 12px 24px; border-radius: 8px; text-decoration: none; font-weight: bold; display: inline-block;">{{.CTA}}</a>
    </p>
    <p style="font-size: 13px; color: #475569;">{{.Expiry}}</p>
    <p style="font-size: 12px; color: #64748b;">{{.Ignore}}</p>
  </div>
</body>
</html>`)
	if err != nil {
		return fmt.Errorf("error parsejant plantilla reset link: %w", err)
	}
	var body bytes.Buffer
	if err := tmpl.Execute(&body, map[string]string{
		"Greeting": greeting,
		"Intro":    intro,
		"ResetURL": resetURL,
		"CTA":      cta,
		"Expiry":   expiry,
		"Ignore":   ignore,
	}); err != nil {
		return err
	}
	return m.sendRawEmail(toEmail, subject, body.String())
}
