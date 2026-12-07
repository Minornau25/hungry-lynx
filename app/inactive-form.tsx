type InactiveFormProps = {
  type: "event" | "suggestion";
};

export default function InactiveForm({ type }: InactiveFormProps) {
  const isEventForm = type === "event";

  return (
    <form className="inactive-form" aria-describedby={`${type}-form-notice`}>
      <p className="contact-form-inactive" id={`${type}-form-notice`} role="status">
        Este formulario está temporalmente inactivo. Todavía no es posible
        enviar {isEventForm ? "propuestas de eventos" : "sugerencias"}.
      </p>
      <fieldset disabled>
        {isEventForm ? (
          <>
            <label htmlFor="event-proposal-name">TU NOMBRE</label>
            <input id="event-proposal-name" name="name" type="text" />
            <label htmlFor="event-proposal-contact">CORREO O TELÉFONO</label>
            <input id="event-proposal-contact" name="contact" type="text" />
            <label htmlFor="event-proposal-title">NOMBRE DEL EVENTO</label>
            <input id="event-proposal-title" name="eventTitle" type="text" />
            <label htmlFor="event-proposal-date">FECHA PROPUESTA</label>
            <input id="event-proposal-date" name="eventDate" type="date" />
            <label htmlFor="event-proposal-details">DESCRIPCIÓN DE LA PROPUESTA</label>
            <textarea id="event-proposal-details" name="details" rows={4} />
          </>
        ) : (
          <>
            <label htmlFor="suggestion-name">TU NOMBRE (OPCIONAL)</label>
            <input id="suggestion-name" name="name" type="text" />
            <label htmlFor="suggestion-contact">CORREO O TELÉFONO (OPCIONAL)</label>
            <input id="suggestion-contact" name="contact" type="text" />
            <label htmlFor="suggestion-details">TU SUGERENCIA</label>
            <textarea id="suggestion-details" name="suggestion" rows={5} />
          </>
        )}
      </fieldset>
      <button className="auth-submit" type="button" disabled>
        FORMULARIO TEMPORALMENTE INACTIVO
      </button>
    </form>
  );
}
