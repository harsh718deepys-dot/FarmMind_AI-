import React, { useState } from 'react';
import { Button, Modal } from 'react-bootstrap';
import { AlertTriangle, PhoneCall } from 'lucide-react';

const SOSButton = ({ inline = false }) => {
  const [show, setShow] = useState(false);

  return (
    <>
      <Button
        size="sm"
        variant={inline ? 'outline-danger' : 'danger'}
        onClick={() => setShow(true)}
        aria-label="Emergency KVK Helpline"
        className={
          inline
            ? 'rounded-circle p-1 d-inline-flex align-items-center justify-content-center border-danger border-opacity-50'
            : 'position-fixed rounded-circle shadow d-none d-md-flex align-items-center justify-content-center'
        }
        style={
          inline
            ? { width: 28, height: 28 }
            : { bottom: '2rem', left: '1.5rem', width: 44, height: 44, zIndex: 1035 }
        }
      >
        <AlertTriangle size={inline ? 14 : 18} />
      </Button>

      <Modal show={show} onHide={() => setShow(false)} centered>
        <Modal.Header closeButton>
          <Modal.Title className="h6 fw-bold text-danger">Emergency Crop &amp; Pest Helpline</Modal.Title>
        </Modal.Header>
        <Modal.Body className="small">
          <p className="mb-3">For urgent crop outbreaks or pesticide poisoning emergencies, contact the Kisan Call Center (24x7 Toll-Free):</p>
          <Button as="a" href="tel:18001801551" variant="danger" className="w-100 d-inline-flex align-items-center justify-content-center gap-2 fw-bold">
            <PhoneCall size={16} /> Call 1800-180-1551
          </Button>
        </Modal.Body>
      </Modal>
    </>
  );
};

export default SOSButton;
