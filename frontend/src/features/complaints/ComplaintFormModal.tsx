
import React, { useState } from 'react';

import { Modal } from '../../components/common/Modal';
import { Button } from '../../components/common/Button';
import { useMutation } from '../../hooks/useMutation';

import { createBookingComplaint } from './api';

import type {
  Complaint,
  ComplaintFormData,
} from '../../types';

import './ComplaintFormModal.css';

export interface ComplaintFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  bookingId: string;
  courtName: string;
  onSuccess: (complaint: Complaint) => void;
}

export function ComplaintFormModal({
  isOpen,
  onClose,
  bookingId,
  courtName,
  onSuccess,
}: ComplaintFormModalProps) {
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [validationError, setValidationError] = useState<string | null>(
    null,
  );

  const {
    mutate,
    isPending,
    error,
    reset,
  } = useMutation<Complaint, ComplaintFormData>({
    mutationFn: (data) =>
      createBookingComplaint(bookingId, data),

    onSuccess: (complaint) => {
      onSuccess(complaint);
      handleClose();
    },
  });

  function handleClose() {
    if (isPending) return;

    setSubject('');
    setDescription('');
    setValidationError(null);

    reset();
    onClose();
  }

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (isPending) return;

    setValidationError(null);

    const trimmedSubject = subject.trim();
    const trimmedDescription = description.trim();

    if (trimmedSubject.length < 3) {
      setValidationError(
        'Tiêu đề khiếu nại phải có ít nhất 3 ký tự.',
      );
      return;
    }

    if (trimmedSubject.length > 150) {
      setValidationError(
        'Tiêu đề khiếu nại không được vượt quá 150 ký tự.',
      );
      return;
    }

    if (trimmedDescription.length < 10) {
      setValidationError(
        'Nội dung chi tiết phải có ít nhất 10 ký tự.',
      );
      return;
    }

    if (trimmedDescription.length > 3000) {
      setValidationError(
        'Nội dung khiếu nại không được vượt quá 3000 ký tự.',
      );
      return;
    }

    mutate({
      subject: trimmedSubject,
      description: trimmedDescription,
    });
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title={`Khiếu nại đơn đặt: ${courtName}`}
      footer={
  <div className="modal-actions">
    <Button
      type="button"
      variant="outline"
      onClick={handleClose}
      disabled={isPending}
    >
      Hủy
    </Button>

    <Button
      type="submit"
      form="complaint-form"
      variant="danger"
      loading={isPending}
      disabled={isPending}
    >
      Gửi khiếu nại
    </Button>
  </div>
}
    >
      <form
        id="complaint-form"
        onSubmit={handleSubmit}
        className="complaint-form"
      >
        <div className="complaint-modal-intro">
          <span className="complaint-modal-icon">📩</span>

          <div>
            <strong>Gửi phản ánh đến Ban Quản Trị</strong>

            <p>
              Vui lòng mô tả rõ vấn đề để chúng tôi có thể
              xem xét và hỗ trợ bạn.
            </p>
          </div>
        </div>

        {(validationError || error) && (
          <div
            className="alert alert-danger complaint-form-error"
            role="alert"
          >
            {validationError || error}
          </div>
        )}

        <div className="form-group">
          <label
            htmlFor="complaint-subject"
            className="form-label"
          >
            Tiêu đề khiếu nại
            <span className="text-danger"> *</span>
          </label>

          <input
            id="complaint-subject"
            type="text"
            className="form-input"
            maxLength={150}
            placeholder="Ví dụ: Sân bị ngập nước, thái độ nhân viên..."
            value={subject}
            onChange={(e) => {
              setSubject(e.target.value);
              setValidationError(null);
            }}
            disabled={isPending}
            required
          />

          <div className="complaint-form-helper">
            <span>Tối thiểu 3 ký tự</span>
            <span>{subject.length}/150</span>
          </div>
        </div>

        <div className="form-group">
          <label
            htmlFor="complaint-desc"
            className="form-label"
          >
            Mô tả chi tiết sự việc
            <span className="text-danger"> *</span>
          </label>

          <textarea
            id="complaint-desc"
            className="form-textarea"
            rows={6}
            maxLength={3000}
            placeholder="Mô tả cụ thể thời gian, vấn đề gặp phải và mong muốn được hỗ trợ..."
            value={description}
            onChange={(e) => {
              setDescription(e.target.value);
              setValidationError(null);
            }}
            disabled={isPending}
            required
          />

          <div className="complaint-form-helper">
            <span>Tối thiểu 10 ký tự</span>
            <span>{description.length}/3000</span>
          </div>
        </div>

        <div className="complaint-form-note">
          <span>ℹ️</span>

          <p>
            Sau khi gửi, bạn có thể theo dõi trạng thái xử lý
            và phản hồi của Ban Quản Trị tại phần lịch sử
            khiếu nại trong chi tiết đơn đặt sân.
          </p>
        </div>
      </form>
    </Modal>
  );
}
