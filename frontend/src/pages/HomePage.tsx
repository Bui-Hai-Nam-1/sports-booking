
import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { searchAvailableVenues } from '../lib/bookingApi';
import { setSearchFilters } from '../features/booking/bookingSlice';
import { useAppDispatch } from '../store/hooks';
import { formatVnd } from '../components/booking/availability-matrix-context';
import type { SearchVenueMatch } from '../types/booking';

const SPORT_OPTIONS = [
  'Bóng đá',
  'Cầu lông',
  'Tennis',
  'Pickleball',
  'Bóng rổ',
];

function getTodayIso() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');

  return `${year}-${month}-${day}`;
}

function getStartingPrice(venue: SearchVenueMatch) {
  const prices = venue.courts
    .map((court) => court.minPricePerHour * 2)
    .filter((price) => Number.isFinite(price) && price > 0);

  return prices.length > 0 ? Math.min(...prices) : null;
}

export function HomePage() {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();

  const [sportType, setSportType] = useState('');
  const [area, setArea] = useState('');
  const [date, setDate] = useState(getTodayIso());

  const [venues, setVenues] = useState<ReadonlyArray<SearchVenueMatch>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;

    async function loadVenues() {
      setLoading(true);
      setError('');

      try {
        const result = await searchAvailableVenues({
          date: getTodayIso(),
          page: 1,
          limit: 6,
        });

        if (active) {
          setVenues(result.items);
        }
      } catch {
        if (active) {
          setError('Không thể tải danh sách sân. Vui lòng thử lại sau.');
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    void loadVenues();

    return () => {
      active = false;
    };
  }, []);

  function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    dispatch(
      setSearchFilters({
        sportType,
        area: area.trim(),
        date,
        startTime: '',
        endTime: '',
      }),
    );

    navigate('/bookings');
  }

  function handleSportClick(sport: string) {
    dispatch(
      setSearchFilters({
        sportType: sport,
        area: '',
        date: getTodayIso(),
        startTime: '',
        endTime: '',
      }),
    );

    navigate('/bookings');
  }

  return (
    <div className="home-page">
      <section className="home-hero">
        <div className="home-hero-content">
          <span className="home-eyebrow">
            SPORTS BOOKING · ĐẶT SÂN TRỰC TUYẾN
          </span>

          <h1>
            Tìm sân yêu thích.
            <br />
            Đặt lịch thật dễ dàng.
          </h1>

          <p>
            Khám phá các sân thể thao quanh bạn, lựa chọn khung giờ phù hợp
            và đặt sân chỉ với vài thao tác.
          </p>

          <div className="home-hero-actions">
            <Link to="/bookings" className="home-primary-link">
              Khám phá sân ngay
            </Link>
            <a href="#featured-venues" className="home-secondary-link">
              Xem sân nổi bật
            </a>
          </div>
        </div>
      </section>

      <section className="home-search-section">
        <form className="home-search-card" onSubmit={handleSearch}>
          <div className="home-section-heading">
            <span className="home-eyebrow">BẮT ĐẦU TÌM KIẾM</span>
            <h2>Tìm sân phù hợp với bạn</h2>
            <p>Chọn môn thể thao, khu vực và ngày muốn chơi.</p>
          </div>

          <div className="home-search-fields">
            <label>
              <span>Môn thể thao</span>
              <select
                value={sportType}
                onChange={(event) => setSportType(event.target.value)}
              >
                <option value="">Tất cả môn thể thao</option>
                {SPORT_OPTIONS.map((sport) => (
                  <option key={sport} value={sport}>
                    {sport}
                  </option>
                ))}
              </select>
            </label>

            <label>
              <span>Khu vực / Tên cụm sân</span>
              <input
                value={area}
                onChange={(event) => setArea(event.target.value)}
                placeholder="Ví dụ: Cầu Giấy..."
              />
            </label>

            <label>
              <span>Ngày chơi</span>
              <input
                type="date"
                min={getTodayIso()}
                value={date}
                onChange={(event) => setDate(event.target.value)}
              />
            </label>

            <button type="submit" className="home-search-button">
              Tìm sân ngay
            </button>
          </div>
        </form>
      </section>

            <section className="home-sports-section">
        <div className="home-section-heading">
          <span className="home-eyebrow">KHÁM PHÁ</span>
          <h2>Bạn muốn chơi môn nào?</h2>
          <p>Lựa chọn môn thể thao để tìm những sân phù hợp.</p>
        </div>

        <div className="home-sport-grid">
          {[
            { name: 'Bóng đá', image: '/images/sports/football.jpg' },
            { name: 'Cầu lông', image: '/images/sports/badminton.jpg' },
            { name: 'Tennis', image: '/images/sports/tennis.jpg' },
            { name: 'Pickleball', image: '/images/sports/pickleball.jpg' },
            { name: 'Bóng rổ', image: '/images/sports/basketball.jpg' },
          ].map((sport) => (
            <button
              type="button"
              key={sport.name}
              className="home-sport-item"
              onClick={() => handleSportClick(sport.name)}
              style={{ backgroundImage: `url("${sport.image}")` }}
            >
              <span className="home-sport-overlay">
                <strong>{sport.name}</strong>
                <span className="home-sport-arrow" aria-hidden="true">
                  →
                </span>
              </span>
            </button>
          ))}
        </div>
      </section>

      <section
        className="home-featured-section"
        id="featured-venues"
      >
        <div className="home-section-heading home-featured-heading">
          <div>
            <span className="home-eyebrow">GỢI Ý CHO BẠN</span>
            <h2>Sân thể thao đang có lịch</h2>
            <p>Danh sách sân được lấy trực tiếp từ hệ thống.</p>
          </div>

          <Link to="/bookings" className="home-view-all">
            Xem tất cả sân →
          </Link>
        </div>

        {loading && (
          <p className="home-state-message">Đang tải danh sách sân...</p>
        )}

        {error && (
          <p className="home-state-message home-error">{error}</p>
        )}

        {!loading && !error && venues.length === 0 && (
          <div className="home-empty-state">
            <h3>Chưa có sân phù hợp để hiển thị</h3>
            <p>Bạn có thể thử tìm kiếm sân với bộ lọc khác.</p>
            <Link to="/bookings">Tìm sân</Link>
          </div>
        )}

        {!loading && !error && venues.length > 0 && (
          <div className="home-venue-grid">
            {venues.map((venue) => {
              const startingPrice = getStartingPrice(venue);

              return (
                <article className="home-venue-card" key={venue.id}>
                  <div className="home-venue-image">
                    {venue.imageUrls.length > 0 ? (
                      <img
                        src={venue.imageUrls[0]}
                        alt={venue.name}
                        loading="lazy"
                      />
                    ) : (
                      <div className="home-venue-placeholder">
                        SPORTS BOOKING
                      </div>
                    )}

                    <span className="home-venue-sport">
                      {venue.sportTypes.slice(0, 2).join(' · ') ||
                        'Sân thể thao'}
                    </span>
                  </div>

                  <div className="home-venue-content">
                    <h3>{venue.name}</h3>

                    <p className="home-venue-address">
                      {venue.address}
                    </p>

                    <div className="home-venue-info">
                      <span>
                        {venue.courts.length} sân con
                      </span>
                      <span>
                        {venue.courts.reduce(
                          (total, court) =>
                            total + court.availableSlotCount,
                          0,
                        )}{' '}
                        khung giờ trống
                      </span>
                    </div>

                    <div className="home-venue-bottom">
                      <div>
                        <small>Giá từ</small>
                        <strong>
                          {startingPrice !== null
                            ? `${formatVnd(startingPrice)}/giờ`
                            : 'Chưa có thông tin'}
                        </strong>
                      </div>

                      <Link to="/bookings">
                        Xem lịch →
                      </Link>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

    </div>
  );
}
